import type { RouteObject } from 'react-router';
import { AdminEventsPage } from '../features/admin/AdminEventsPage';
import { GuestOnly, RequireAdmin, RequireAuth } from '../features/auth/guards';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { MyBookingsPage } from '../features/bookings/MyBookingsPage';
import { EventsPage } from '../features/events/EventsPage';
import { Layout } from './Layout';
import { NotFoundPage } from './NotFoundPage';

/** The whole route tree. Used by the browser router and, in tests, by a memory router. */
export const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    path: '/',
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <EventsPage /> },
          { path: 'bookings', element: <MyBookingsPage /> },
          {
            element: <RequireAdmin />,
            children: [{ path: 'admin', element: <AdminEventsPage /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
