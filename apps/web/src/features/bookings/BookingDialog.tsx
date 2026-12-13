import { Minus, PartyPopper, Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApproxPrice } from '../../components/Price';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { ApiError } from '../../lib/api';
import {
  CATEGORY_STYLES,
  formatDateTime,
  formatMoney,
  formatPrice,
  pluralize,
} from '../../lib/format';
import { randomId } from '../../lib/id';
import type { Booking, TicketEvent } from '../../lib/types';
import { useBookTickets } from './useBookings';

/** Same rules as the API (BR-2), checked before sending. */
function validateTickets(raw: string, available: number): string | undefined {
  if (raw.trim() === '') return 'Enter the number of tickets';
  const tickets = Number(raw);
  if (!Number.isFinite(tickets)) return 'Enter the number of tickets';
  if (!Number.isInteger(tickets)) return 'Tickets must be a whole number';
  if (tickets < 1) return 'Book at least 1 ticket';
  if (tickets > available) return `Only ${pluralize(available, 'seat')} available`;
  return undefined;
}

/** A 5xx or a dropped connection may still have booked: retry with the same key so it can't double-book. */
const mayHaveBooked = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.status >= 500);

export function BookingDialog({ event, onClose }: { event: TicketEvent; onClose: () => void }) {
  const [tickets, setTickets] = useState('1');
  const [available, setAvailable] = useState(event.seatsAvailable);
  const [fieldError, setFieldError] = useState<string>();
  const [idempotencyKey, setIdempotencyKey] = useState(randomId);
  const [booking, setBooking] = useState<Booking>();
  const input = useRef<HTMLInputElement>(null);
  const book = useBookTickets(event.id);

  const count = Number(tickets);
  const validCount = Number.isInteger(count) && count >= 1 ? count : 0;

  const step = (delta: number) => {
    setFieldError(undefined);
    setTickets(String(Math.min(available, Math.max(1, (validCount || 1) + delta))));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = validateTickets(tickets, available);
    setFieldError(problem);
    if (problem) return input.current?.focus();
    book.mutate(
      { tickets: count, idempotencyKey },
      {
        onSuccess: setBooking,
        onError: (error) => {
          if (!mayHaveBooked(error)) setIdempotencyKey(randomId());
          if (error instanceof ApiError && error.code === 'INSUFFICIENT_SEATS') {
            setAvailable(Number(error.details?.available ?? 0));
          }
        },
      },
    );
  };

  const style = CATEGORY_STYLES[event.category];
  return (
    <Dialog
      label={`Book ${event.name}`}
      onClose={onClose}
      initialFocus={booking ? undefined : input}
    >
      <div className={`${style.bg} h-2 w-full`} />
      {booking ? (
        <div className="p-6 text-center sm:p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-success/15 text-success">
            <PartyPopper aria-hidden className="size-7" />
          </div>
          <h2 className="mt-4 text-3xl font-extrabold">You're going!</h2>
          <div className="ticket mx-auto mt-6 rounded-2xl border border-line bg-bg p-5 text-left">
            <p className="font-bold">{event.name}</p>
            <p className="text-sm text-muted">{formatDateTime(event.startsAt, event.timezone)}</p>
            <p className="text-sm text-muted">{event.venue}</p>
            <div className="mt-4 flex items-end justify-between border-t border-dashed border-line pt-3">
              <span className="font-semibold">
                {pluralize(booking.tickets, 'ticket')} · {formatMoney(booking.totalPrice)}
              </span>
              <span className="font-mono text-xs text-muted">
                #{booking.id.slice(0, 8).toUpperCase()}
              </span>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
            <Link
              to="/bookings"
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:brightness-110"
            >
              View my bookings
            </Link>
            <Button variant="secondary" onClick={onClose} className="flex-1">
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="p-6 sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">Book tickets</p>
          <h2 className="mt-1 pr-8 text-2xl font-extrabold">{event.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {formatDateTime(event.startsAt, event.timezone)} · {event.venue}
          </p>

          <div className="mt-6 space-y-4">
            {book.isError && (
              <Alert>
                {book.error.message}
                {book.error instanceof ApiError && book.error.code === 'TICKET_LIMIT_REACHED' && (
                  <>
                    {' '}
                    <Link
                      to={`/support?event=${event.id}`}
                      onClick={onClose}
                      className="font-semibold underline"
                    >
                      Ask for a group booking
                    </Link>
                  </>
                )}
              </Alert>
            )}
            <div>
              <label htmlFor="tickets" className="mb-1.5 block text-sm font-medium">
                Tickets
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Remove a ticket"
                  disabled={validCount <= 1}
                  onClick={() => step(-1)}
                  className="grid size-11 place-items-center rounded-full border border-line transition hover:bg-surface-2 disabled:opacity-40"
                >
                  <Minus aria-hidden className="size-4" />
                </button>
                <input
                  ref={input}
                  id="tickets"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={available}
                  step={1}
                  value={tickets}
                  onChange={(e) => {
                    setFieldError(undefined);
                    setTickets(e.target.value);
                  }}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? 'tickets-error' : 'tickets-hint'}
                  className="w-20 rounded-xl border border-line bg-bg py-2 text-center font-display text-2xl font-bold focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 aria-invalid:border-danger"
                />
                <button
                  type="button"
                  aria-label="Add a ticket"
                  disabled={validCount >= available}
                  onClick={() => step(1)}
                  className="grid size-11 place-items-center rounded-full border border-line transition hover:bg-surface-2 disabled:opacity-40"
                >
                  <Plus aria-hidden className="size-4" />
                </button>
              </div>
              {fieldError ? (
                <p id="tickets-error" className="mt-1.5 text-sm text-danger">
                  {fieldError}
                </p>
              ) : (
                <p id="tickets-hint" className="mt-1.5 text-sm text-muted">
                  {pluralize(available, 'seat')} available
                </p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
              <span className="text-sm text-muted">
                {validCount || 0} × {formatPrice(event.price)}
              </span>
              <span className="flex flex-col items-end">
                <span className="font-display text-2xl font-extrabold">
                  {formatMoney(validCount * event.price)}
                </span>
                <ApproxPrice amount={validCount * event.price} />
              </span>
            </div>

            <Button type="submit" loading={book.isPending} className="w-full py-3 text-base">
              Confirm booking
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
