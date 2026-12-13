import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { TicketEvent } from '../../lib/types';
import { useAuth } from '../auth/AuthContext';

/**
 * The event being booked, if any. A visitor who taps Book is asked to log in first, then
 * brought back to that event's page with the booking open (?book=1).
 */
export function useStartBooking() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<TicketEvent | null>(null);
  const start = (event: TicketEvent) => {
    if (user) return setBooking(event);
    void navigate('/login', {
      state: { from: { pathname: `/events/${event.id}`, search: '?book=1' } },
    });
  };
  return { booking, start, close: () => setBooking(null), open: setBooking };
}
