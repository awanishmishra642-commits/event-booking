import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorState } from '../../components/ErrorState';
import { ApproxPrice } from '../../components/Price';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { ApiError, api } from '../../lib/api';
import {
  CATEGORY_LABELS,
  CATEGORY_STYLES,
  formatDay,
  formatPrice,
  formatTime,
  formatZonedTime,
} from '../../lib/format';
import { sameClock } from '../../lib/timezone';
import type { TicketEvent } from '../../lib/types';
import { useViewer } from '../../lib/viewer';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../bookings/BookingDialog';
import { Availability } from './EventCard';
import { useStartBooking } from './useStartBooking';

const backLink = (
  <Link to="/" className="inline-flex items-center gap-1.5 font-semibold text-muted hover:text-ink">
    <ArrowLeft aria-hidden className="size-4" /> All events
  </Link>
);

/** One event, at a link anyone can open and share: /events/:id. */
export function EventPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const viewer = useViewer();
  const [params, setParams] = useSearchParams();
  const { booking, start, close, open } = useStartBooking();
  const event = useQuery({
    queryKey: ['events', 'one', id],
    queryFn: ({ signal }) => api.get<TicketEvent>(`/api/events/${id}`, { signal }),
  });

  // Back from logging in to book (?book=1): open the booking straight away.
  const wantsToBook = params.get('book') === '1';
  useEffect(() => {
    if (!wantsToBook || !user || !event.data) return;
    open(event.data);
    setParams({}, { replace: true });
  }, [wantsToBook, user, event.data, open, setParams]);

  if (event.isPending) return <Spinner className="size-6 text-accent" label="Loading the event…" />;
  if (event.isError) {
    if (event.error instanceof ApiError && event.error.status === 404) {
      return (
        <div className="space-y-4 py-10 text-center">
          <h1 className="text-3xl font-extrabold">Event not found</h1>
          <p className="text-muted">It may have been removed, or the link is mistyped.</p>
          <Link to="/" className="font-semibold text-accent hover:underline">
            See all events
          </Link>
        </div>
      );
    }
    return (
      <ErrorState
        title="Couldn't load this event"
        error={event.error}
        onRetry={() => event.refetch()}
        retrying={event.isFetching}
      />
    );
  }

  const e = event.data;
  const style = CATEGORY_STYLES[e.category];
  return (
    <div className="space-y-6">
      {backLink}
      <article className="space-y-6 rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <header className="space-y-2">
          <p className={`text-sm font-bold uppercase tracking-wider ${style.text}`}>
            {CATEGORY_LABELS[e.category]} <span className="font-mono text-muted">· {e.code}</span>
          </p>
          <h1 className="text-4xl font-extrabold sm:text-5xl">{e.name}</h1>
        </header>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex gap-3">
            <CalendarDays aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
            <div>
              <dt className="sr-only">When</dt>
              <dd className="font-semibold">
                {formatDay(e.startsAt, e.timezone)} · {formatZonedTime(e.startsAt, e.timezone)}
              </dd>
              {!sameClock(new Date(e.startsAt), e.timezone, viewer.timeZone) && (
                <dd className="text-sm text-muted">
                  {formatTime(e.startsAt, viewer.timeZone)} your time
                </dd>
              )}
            </div>
          </div>
          <div className="flex gap-3">
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
            <div>
              <dt className="sr-only">Where</dt>
              <dd className="font-semibold">{e.venue}</dd>
            </div>
          </div>
        </dl>
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5">
          <div className="flex flex-col">
            <span className="font-display text-3xl font-extrabold">{formatPrice(e.price)}</span>
            <ApproxPrice amount={e.price} />
            <Availability seats={e.seatsAvailable} />
          </div>
          {e.seatsAvailable === 0 ? (
            <Button variant="secondary" disabled>
              Sold out
            </Button>
          ) : (
            <Button aria-label={`Book tickets for ${e.name}`} onClick={() => start(e)}>
              <Ticket aria-hidden className="size-4" /> Book tickets
            </Button>
          )}
        </div>
      </article>
      {booking && <BookingDialog event={booking} onClose={close} />}
    </div>
  );
}
