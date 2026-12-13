import { CalendarClock, MapPin, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Pagination } from '../../components/Pagination';
import { Link } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { ApproxPrice } from '../../components/Price';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toaster';
import {
  CATEGORY_STYLES,
  dayNumber,
  formatDateTime,
  formatMoney,
  monthShort,
  pluralize,
} from '../../lib/format';
import type { MyBooking } from '../../lib/types';
import { useCancelBooking, useMyBookings } from './useBookings';

function statusLabel(booking: MyBooking) {
  if (booking.status === 'CANCELLED')
    return { text: 'Cancelled', className: 'bg-surface-2 text-muted' };
  if (booking.canCancel) return { text: 'Confirmed', className: 'bg-success/15 text-success' };
  return { text: 'Attended', className: 'bg-ink/10 text-ink' };
}

function BookingRow({
  booking,
  onCancel,
}: {
  booking: MyBooking;
  onCancel?: (booking: MyBooking) => void;
}) {
  const status = statusLabel(booking);
  const dimmed = booking.status === 'CANCELLED';
  return (
    <li
      className={`flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:p-5`}
    >
      <div
        aria-hidden
        className={`${CATEGORY_STYLES[booking.event.category].bg} flex size-16 shrink-0 flex-col items-center justify-center rounded-xl text-on-category`}
      >
        <span className="text-[10px] font-bold tracking-widest">
          {monthShort(booking.event.startsAt, booking.event.timezone)}
        </span>
        <span className="font-display text-2xl font-extrabold leading-none">
          {dayNumber(booking.event.startsAt, booking.event.timezone)}
        </span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className={`text-lg font-bold ${dimmed ? 'line-through decoration-muted/60' : ''}`}>
            {booking.event.name}
          </h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${status.className}`}>
            {status.text}
          </span>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <CalendarClock aria-hidden className="size-3.5" />
          {formatDateTime(booking.event.startsAt, booking.event.timezone)}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <MapPin aria-hidden className="size-3.5" />
          {booking.event.venue}
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <div className="flex flex-col sm:items-end">
          <p className="font-semibold">
            {pluralize(booking.tickets, 'ticket')} · {formatMoney(booking.totalPrice)}
          </p>
          <ApproxPrice amount={booking.totalPrice} />
        </div>
        {onCancel && (
          <Button
            variant="secondary"
            aria-label={`Cancel booking for ${booking.event.name}`}
            onClick={() => onCancel(booking)}
            className="py-2"
          >
            Cancel
          </Button>
        )}
      </div>
    </li>
  );
}

type CancelOutcome = { cancelled: true } | { error: string };

function ConfirmCancel({
  booking,
  onClose,
}: {
  booking: MyBooking;
  onClose: (outcome?: CancelOutcome) => void;
}) {
  const cancel = useCancelBooking();
  return (
    <Dialog role="alertdialog" label="Cancel this booking?" onClose={() => onClose()}>
      <div className="p-6 sm:p-8">
        <h2 className="pr-8 text-2xl font-extrabold">Cancel this booking?</h2>
        <p className="mt-2 text-muted">
          {pluralize(booking.tickets, 'ticket')} for {booking.event.name} will be released for
          others to book. This can't be undone.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="danger"
            loading={cancel.isPending}
            className="flex-1"
            onClick={() =>
              cancel.mutate(booking.id, {
                onSuccess: () => onClose({ cancelled: true }),
                onError: (e) => onClose({ error: e.message }),
              })
            }
          >
            Yes, cancel
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => onClose()}>
            Keep booking
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function MyBookingsPage() {
  const [page, setPage] = useState(1);
  const bookings = useMyBookings(page);
  const rows = bookings.data?.data;
  const toast = useToast();
  const [cancelling, setCancelling] = useState<MyBooking>();
  const [error, setError] = useState<string>();

  const upcoming = rows?.filter((b) => b.status === 'CONFIRMED' && b.canCancel) ?? [];
  const history = rows?.filter((b) => !(b.status === 'CONFIRMED' && b.canCancel)) ?? [];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-4xl font-extrabold sm:text-5xl">My bookings</h1>
        <p className="mt-2 text-lg text-muted">Your tickets, all in one place.</p>
      </header>

      {error && <Alert>{error}</Alert>}

      {bookings.isError ? (
        <ErrorState
          title="Couldn't load your bookings"
          error={bookings.error}
          onRetry={() => bookings.refetch()}
          retrying={bookings.isFetching}
        />
      ) : bookings.isPending ? (
        <Spinner className="size-6 text-accent" label="Loading your bookings…" />
      ) : bookings.data.meta.total === 0 ? (
        <EmptyState icon={<Ticket className="size-7" />} title="No bookings yet">
          <p>When you book tickets they'll show up here.</p>
          <Link
            to="/"
            className="mt-5 inline-block rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:brightness-110"
          >
            Browse events
          </Link>
        </EmptyState>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Upcoming</h2>
              <ul aria-label="Upcoming" className="space-y-3">
                {upcoming.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} onCancel={setCancelling} />
                ))}
              </ul>
            </section>
          )}
          {history.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold text-muted">Past and cancelled</h2>
              <ul aria-label="Past and cancelled" className="space-y-3">
                {history.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} />
                ))}
              </ul>
            </section>
          )}
          <Pagination
            page={bookings.data.meta.page}
            totalPages={bookings.data.meta.totalPages}
            onChange={setPage}
          />
        </>
      )}

      {cancelling && (
        <ConfirmCancel
          booking={cancelling}
          onClose={(outcome) => {
            setCancelling(undefined);
            if (!outcome) return;
            if ('error' in outcome) return setError(outcome.error);
            setError(undefined);
            toast('Booking cancelled. Your seats are released.');
          }}
        />
      )}
    </div>
  );
}
