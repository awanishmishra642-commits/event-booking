import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { FullPageSpinner } from '../../components/ui/Spinner';
import { useAuth } from './AuthContext';

/** Where the user was heading before we sent them to log in. */
function returnPath(state: unknown): string {
  const from = (state as { from?: Location } | null)?.from;
  return from ? `${from.pathname}${from.search}` : '/';
}

/** Pages behind this need a logged-in user; others are sent to /login and brought back after. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Admin-only pages. The API enforces this too; this just keeps users out of screens they can't use. */
export function RequireAdmin() {
  const { user } = useAuth();
  return user?.role === 'ADMIN' ? <Outlet /> : <Navigate to="/" replace />;
}

/** Staff pages: support agents and admins. The API enforces this too. */
export function RequireStaff() {
  const { user } = useAuth();
  return user?.role === 'SUPPORT' || user?.role === 'ADMIN' ? (
    <Outlet />
  ) : (
    <Navigate to="/" replace />
  );
}

/** Login/register: a logged-in user goes straight on to where they were heading. */
export function GuestOnly() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'authenticated') return <Navigate to={returnPath(location.state)} replace />;
  return <Outlet />;
}
