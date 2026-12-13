import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';
import { Spinner } from '../components/ui/Spinner';
import { GuestOnly, RequireAdmin, RequireAuth, RequireStaff } from '../features/auth/guards';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { MyBookingsPage } from '../features/bookings/MyBookingsPage';
import { EventPage } from '../features/events/EventPage';
import { EventsPage } from '../features/events/EventsPage';
import { SupportInboxPage } from '../features/support/SupportInboxPage';
import { SupportPage } from '../features/support/SupportPage';
import { Layout } from './Layout';
import { NotFoundPage } from './NotFoundPage';

// Admin screens are only for admins: load their code on demand to keep the main bundle small.
const AdminEventsPage = lazy(() =>
  import('../features/admin/AdminEventsPage').then((m) => ({ default: m.AdminEventsPage })),
);
const AdminStaffPage = lazy(() =>
  import('../features/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage })),
);

/** The whole route tree. Used by the browser router and, in tests, by a memory router. */
export const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  // From emailed links: work whether or not someone is logged in.
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    path: '/',
    element: <Layout />,
    children: [
      // Public: anyone can browse and share events.
      { index: true, element: <EventsPage /> },
      { path: 'events/:id', element: <EventPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: 'bookings', element: <MyBookingsPage /> },
          { path: 'support', element: <SupportPage /> },
          {
            element: <RequireStaff />,
            children: [{ path: 'support/inbox', element: <SupportInboxPage /> }],
          },
          {
            element: <RequireAdmin />,
            children: [
              {
                path: 'admin',
                element: (
                  <Suspense fallback={<Spinner className="size-6 text-accent" label="Loading…" />}>
                    <AdminEventsPage />
                  </Suspense>
                ),
              },
              {
                path: 'admin/staff',
                element: (
                  <Suspense fallback={<Spinner className="size-6 text-accent" label="Loading…" />}>
                    <AdminStaffPage />
                  </Suspense>
                ),
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
