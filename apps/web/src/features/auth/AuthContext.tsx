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
import { api, session } from '../../lib/api';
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
  logout(): Promise<void>;
  /** The API returned a fresher copy of the logged-in user (e.g. email now confirmed). */
  updateUser(user: User): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ANONYMOUS: AuthState = { status: 'anonymous', user: null };

/**
 * Owns the session state. The session itself is an HttpOnly cookie: on load we ask the
 * API who we are (GET /api/auth/me), and drop the user on logout or on any 401.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

  useEffect(() => {
    if (state.status !== 'loading') return;
    let active = true;
    api
      .get<{ user: User }>('/api/auth/me')
      .then(({ user }) => active && setState({ status: 'authenticated', user }))
      .catch(() => active && setState(ANONYMOUS));
    return () => {
      active = false;
    };
  }, [state.status]);

  const endSession = useCallback(() => {
    setState(ANONYMOUS);
    queryClient.clear(); // never show the previous user's data to the next one
  }, [queryClient]);

  useEffect(
    () =>
      session.onEnded(() =>
        setState((current) => {
          if (current.status !== 'authenticated') return current;
          queryClient.clear();
          return ANONYMOUS;
        }),
      ),
    [queryClient],
  );

  /** The API has set the session cookie ("remember me" makes it last 30 days). */
  const startSession = useCallback(({ user }: AuthResponse) => {
    setState({ status: 'authenticated', user });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      login: async (credentials) =>
        startSession(await api.post<AuthResponse>('/api/auth/login', credentials)),
      // A new account starts with a normal session; "remember me" is offered at login.
      register: async (details) =>
        startSession(await api.post<AuthResponse>('/api/auth/register', details)),
      updateUser: (user) =>
        setState((current) =>
          current.status === 'authenticated' && current.user.id === user.id
            ? { status: 'authenticated', user }
            : current,
        ),
      logout: async () => {
        // Even if the server can't be reached, the app forgets the user.
        await api.post('/api/auth/logout').catch(() => undefined);
        endSession();
      },
    }),
    [state, startSession, endSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
