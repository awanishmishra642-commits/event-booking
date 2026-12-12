import { AppError } from '../../shared/errors/app-error.js';
import { toPublicUser, type PublicUser, type UserRepository } from '../users/user.repository.js';
import type { PasswordHasher, TokenService } from './auth.types.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
  /** Long-lived token ("remember me") instead of a short session. */
  rememberMe?: boolean;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

const normaliseEmail = (email: string) => email.trim().toLowerCase();

/**
 * Registration and login rules. Input shape is validated at the HTTP layer;
 * this class owns the business rules and depends only on interfaces.
 */
export class AuthService {
  /** Hash checked for unknown emails, so they take as long as wrong passwords. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register({ name, email, password }: RegisterInput): Promise<AuthResult> {
    const normalisedEmail = normaliseEmail(email);
    if (await this.users.findByEmail(normalisedEmail)) {
      throw new AppError('EMAIL_TAKEN', 'Email is already registered');
    }

    // Role is never taken from input: self-registration can only ever create a USER.
    const user = await this.users.create({
      name: name.trim(),
      email: normalisedEmail,
      passwordHash: await this.hasher.hash(password),
      role: 'USER',
    });

    return this.issue(toPublicUser(user));
  }

  async login({ email, password, rememberMe = false }: LoginInput): Promise<AuthResult> {
    const user = await this.users.findByEmail(normaliseEmail(email));

    this.dummyHash ??= this.hasher.hash('timing-equaliser');
    const hashToCheck = user?.passwordHash ?? (await this.dummyHash);
    const passwordMatches = await this.hasher.verify(password, hashToCheck);

    if (!user || !passwordMatches) {
      throw new AppError('UNAUTHENTICATED', 'Invalid email or password');
    }
    return this.issue(toPublicUser(user), rememberMe);
  }

  /** Current profile for a verified token; 401 if the account no longer exists. */
  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new AppError('UNAUTHENTICATED', 'Account no longer exists');
    return toPublicUser(user);
  }

  private async issue(user: PublicUser, remember = false): Promise<AuthResult> {
    return {
      user,
      token: await this.tokens.sign({ userId: user.id, role: user.role }, { remember }),
    };
  }
}
