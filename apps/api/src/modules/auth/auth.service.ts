import { AppError } from '../../shared/errors/app-error.js';
import { toPublicUser, type PublicUser, type UserRepository } from '../users/user.repository.js';
import type { PasswordHasher, Role, TokenService } from './auth.types.js';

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
    /** Emails the new user a link to confirm their address. */
    private readonly verification?: { sendVerification(userId: string): Promise<void> },
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    // Role is never taken from input: self-registration can only ever create a USER.
    const user = await this.createAccount(input, 'USER');
    void this.verification?.sendVerification(user.id); // never fails the sign-up
    return this.issue(user);
  }

  /**
   * An admin creates a support agent; the agent logs in with the password the admin set.
   * The admin vouches for the address, so it counts as verified.
   */
  async createSupportAgent(input: RegisterInput): Promise<PublicUser> {
    return this.createAccount(input, 'SUPPORT', new Date());
  }

  /**
   * An admin removes a support agent: they become a customer again, and every session
   * they have ends now (the role is read per request, so this takes effect at once).
   */
  async removeSupportAgent(id: string): Promise<void> {
    const user = await this.users.findById(id);
    if (!user || user.role !== 'SUPPORT') {
      throw new AppError('NOT_FOUND', 'Support agent not found');
    }
    await this.users.setRole(id, 'USER');
    await this.tokens.revokeAllForUser(id);
  }

  /** Admins and support staff, for the admin's team list. */
  async listStaff(): Promise<PublicUser[]> {
    return (await this.users.listByRoles(['ADMIN', 'SUPPORT'])).map(toPublicUser);
  }

  private async createAccount(
    { name, email, password }: RegisterInput,
    role: Role,
    emailVerifiedAt: Date | null = null,
  ): Promise<PublicUser> {
    const normalisedEmail = normaliseEmail(email);
    if (await this.users.findByEmail(normalisedEmail)) {
      throw new AppError('EMAIL_TAKEN', 'Email is already registered');
    }
    const user = await this.users.create({
      name: name.trim(),
      email: normalisedEmail,
      passwordHash: await this.hasher.hash(password),
      role,
      emailVerifiedAt,
    });
    return toPublicUser(user);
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
