import { lazy, Suspense, type ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { Spinner } from '../components/ui/Spinner';
import { GuestOnly, RequireAdmin, RequireAuth, RequireStaff } from '../features/auth/guards';
import { EventsPage } from '../features/events/EventsPage';
import { Layout } from './Layout';
import { NotFoundPage } from './NotFoundPage';

/**
 * Loads a page's code the first time it is opened. The home page (event list) ships in the
 * main bundle; every other page, and the libraries only it uses, come on demand.
 */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  const Page = lazy<ComponentType>(() => load().then((m) => ({ default: m[name] })));
  return (
    <Suspense fallback={<Spinner className="size-6 text-accent" label="Loading…" />}>
      <Page />
    </Suspense>
  );
}

/** The whole route tree. Used by the browser router and, in tests, by a memory router. */
export const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: page(() => import('../features/auth/LoginPage'), 'LoginPage') },
      {
        path: '/register',
        element: page(() => import('../features/auth/RegisterPage'), 'RegisterPage'),
      },
    ],
  },
  // From emailed links: work whether or not someone is logged in.
  {
    path: '/forgot-password',
    element: page(() => import('../features/auth/ForgotPasswordPage'), 'ForgotPasswordPage'),
  },
  {
    path: '/reset-password',
    element: page(() => import('../features/auth/ResetPasswordPage'), 'ResetPasswordPage'),
  },
  {
    path: '/',
    element: <Layout />,
    children: [
      // Public: anyone can browse and share events.
      { index: true, element: <EventsPage /> },
      {
        path: 'events/:id',
        element: page(() => import('../features/events/EventPage'), 'EventPage'),
      },
      {
        path: 'verify-email',
        element: page(() => import('../features/auth/VerifyEmailPage'), 'VerifyEmailPage'),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'bookings',
            element: page(() => import('../features/bookings/MyBookingsPage'), 'MyBookingsPage'),
          },
          {
            path: 'support',
            element: page(() => import('../features/support/SupportPage'), 'SupportPage'),
          },
          {
            element: <RequireStaff />,
            children: [
              {
                path: 'support/inbox',
                element: page(
                  () => import('../features/support/SupportInboxPage'),
                  'SupportInboxPage',
                ),
              },
            ],
          },
          {
            element: <RequireAdmin />,
            children: [
              {
                path: 'admin',
                element: page(() => import('../features/admin/AdminEventsPage'), 'AdminEventsPage'),
              },
              {
                path: 'admin/staff',
                element: page(() => import('../features/admin/AdminStaffPage'), 'AdminStaffPage'),
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
