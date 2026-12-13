import { CalendarDays, Inbox, LifeBuoy, Moon, ShieldCheck, Sun, Ticket } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from '../components/Logo';
import { useAuth } from '../features/auth/AuthContext';
import { useTheme } from '../hooks/useTheme';
import { AccountMenu } from './AccountMenu';
import { CurrencyPicker } from './CurrencyPicker';
import { VerifyEmailBanner } from './VerifyEmailBanner';

/**
 * One nav for every screen size: a bottom tab bar on phones, pills in the header from `sm` up.
 */
const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-semibold transition sm:flex-none sm:rounded-full sm:px-3.5 sm:py-1.5 sm:text-sm ${
    isActive ? 'text-accent sm:bg-ink sm:text-bg' : 'text-muted hover:text-ink'
  }`;
const navIcon = 'size-5 sm:hidden';

export function Layout() {
  const { user, status } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      {/* No backdrop blur on phones: it would trap the fixed bottom nav inside the header. */}
      <header className="sticky top-0 z-10 border-b border-line/70 bg-bg sm:bg-bg/85 sm:backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] sm:static sm:ml-6 sm:gap-1 sm:border-0 sm:bg-transparent sm:pb-0"
          >
            <NavLink to="/" end className={navClass}>
              <CalendarDays aria-hidden className={navIcon} />
              Events
            </NavLink>
            {user && (
              <>
                <NavLink to="/bookings" className={navClass}>
                  <Ticket aria-hidden className={navIcon} />
                  My bookings
                </NavLink>
                <NavLink to="/support" end className={navClass}>
                  <LifeBuoy aria-hidden className={navIcon} />
                  Support
                </NavLink>
              </>
            )}
            {(user?.role === 'SUPPORT' || user?.role === 'ADMIN') && (
              <NavLink to="/support/inbox" className={navClass}>
                <Inbox aria-hidden className={navIcon} />
                Inbox
              </NavLink>
            )}
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={navClass}>
                <ShieldCheck aria-hidden className={navIcon} />
                Admin
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <CurrencyPicker />
            <button
              type="button"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="rounded-full p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
            >
              {theme === 'dark' ? (
                <Sun aria-hidden className="size-5" />
              ) : (
                <Moon aria-hidden className="size-5" />
              )}
            </button>
            {user ? (
              <AccountMenu />
            ) : (
              status === 'anonymous' && (
                <span className="ml-1 flex items-center gap-1">
                  <Link
                    to="/login"
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-bg hover:opacity-90"
                  >
                    Sign up
                  </Link>
                </span>
              )
            )}
          </div>
        </div>
      </header>
      <VerifyEmailBanner />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-28 text-xs text-muted sm:px-6 sm:pb-8">
        Prices are in Indian rupees; other currencies are approximate.{' '}
        <a href="https://www.exchangerate-api.com" className="underline hover:text-ink">
          Rates by Exchange Rate API
        </a>
        .
      </footer>
    </div>
  );
}
