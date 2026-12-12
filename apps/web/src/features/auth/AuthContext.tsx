import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, tokenStore } from '../../lib/api';
import type { AuthResponse, User } from '../../lib/types';

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'anonymous'; user: null }
  | { status: 'authenticated'; user: User };

interface AuthContextValue {
  status: AuthState['status'];
  user: User | null;
  login(credentials: { email: string; password: string; rememberMe: boolean }): Promise<void>;
  register(details: { name: string; email: string; password: string }): Promise<void>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ANONYMOUS: AuthState = { status: 'anonymous', user: null };

/**
 * Owns the session: restores it from the saved token on load (GET /api/auth/me),
 * and drops it whenever the token is removed (logout, or a 401 seen by the API client).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() =>
    tokenStore.get() ? { status: 'loading', user: null } : ANONYMOUS,
  );

  useEffect(() => {
    if (state.status !== 'loading') return;
    let active = true;
    api
      .get<{ user: User }>('/api/auth/me')
      .then(({ user }) => active && setState({ status: 'authenticated', user }))
      .catch(() => {
        if (!active) return;
        tokenStore.set(null);
        setState(ANONYMOUS);
      });
    return () => {
      active = false;
    };
  }, [state.status]);

  useEffect(
    () =>
      tokenStore.subscribe((token) => {
        if (token) return;
        setState(ANONYMOUS);
        queryClient.clear(); // never show the previous user's data to the next one
      }),
    [queryClient],
  );

  /** `remember`: keep the login after the browser closes (a 30-day token from the API). */
  const startSession = useCallback(({ user, token }: AuthResponse, remember: boolean) => {
    tokenStore.set(token, { remember });
    setState({ status: 'authenticated', user });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      login: async (credentials) =>
        startSession(
          await api.post<AuthResponse>('/api/auth/login', credentials),
          credentials.rememberMe,
        ),
      // A new account starts with a normal session; "remember me" is offered at login.
      register: async (details) =>
        startSession(await api.post<AuthResponse>('/api/auth/register', details), false),
      logout: () => tokenStore.set(null),
    }),
    [state, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
