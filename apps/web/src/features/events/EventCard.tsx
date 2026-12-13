import { MapPin, Ticket } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { ApproxPrice } from '../../components/Price';
import { Button } from '../../components/ui/Button';
import {
  CATEGORY_LABELS,
  CATEGORY_STYLES,
  dayNumber,
  formatDay,
  formatPrice,
  formatTime,
  formatZonedTime,
  monthShort,
} from '../../lib/format';
import { sameClock } from '../../lib/timezone';
import type { TicketEvent } from '../../lib/types';
import { useViewer } from '../../lib/viewer';

export const LOW_SEATS = 10;

export function Availability({ seats }: { seats: number }) {
  if (seats === 0) return null; // the disabled "Sold out" button says it
  if (seats <= LOW_SEATS)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-accent">
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-accent" />
        Only {seats} left
      </span>
    );
  return <span className="whitespace-nowrap text-sm text-muted">{seats} seats left</span>;
}

/** An event as a ticket: date stub on the left, perforation, details on the right. */
export function EventCard({
  event,
  onBook,
}: {
  event: TicketEvent;
  onBook?: (event: TicketEvent) => void;
}) {
  const titleId = useId();
  const viewer = useViewer();
  const style = CATEGORY_STYLES[event.category];
  const soldOut = event.seatsAvailable === 0;
  return (
    <article
      aria-labelledby={titleId}
      className={`group flex overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg`}
    >
      <div
        className={`${style.bg} flex w-20 shrink-0 flex-col items-center justify-center text-on-category`}
      >
        <span className="text-xs font-bold tracking-widest">
          {monthShort(event.startsAt, event.timezone)}
        </span>
        <span className="font-display text-3xl font-extrabold leading-none">
          {dayNumber(event.startsAt, event.timezone)}
        </span>
      </div>
      <div aria-hidden className="relative w-0 border-l-2 border-dashed border-line">
        <span className="absolute -left-2.5 -top-2.5 size-5 rounded-full border border-line bg-bg" />
        <span className="absolute -bottom-2.5 -left-2.5 size-5 rounded-full border border-line bg-bg" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-bold uppercase tracking-wider ${style.text}`}>
            {CATEGORY_LABELS[event.category]}
          </span>
          <span className="font-mono text-xs text-muted">{event.code}</span>
        </div>
        <h2 id={titleId} className="line-clamp-2 text-xl font-bold leading-snug">
          <Link to={`/events/${event.id}`} className="hover:underline">
            {event.name}
          </Link>
        </h2>
        <div className="space-y-1 text-sm text-muted">
          <p>
            <span>{formatDay(event.startsAt, event.timezone)}</span> ·{' '}
            <span>{formatZonedTime(event.startsAt, event.timezone)}</span>
          </p>
          {!sameClock(new Date(event.startsAt), event.timezone, viewer.timeZone) && (
            <p className="text-xs">{formatTime(event.startsAt, viewer.timeZone)} your time</p>
          )}
          <p className="flex items-center gap-1.5">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{event.venue}</span>
          </p>
        </div>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-3">
          <div className="flex flex-col">
            <span className="font-display text-2xl font-extrabold">{formatPrice(event.price)}</span>
            <ApproxPrice amount={event.price} />
            <Availability seats={event.seatsAvailable} />
          </div>
          {soldOut ? (
            <Button variant="secondary" disabled>
              Sold out
            </Button>
          ) : (
            <Button aria-label={`Book tickets for ${event.name}`} onClick={() => onBook?.(event)}>
              <Ticket aria-hidden className="size-4" /> Book
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div
      aria-hidden
      className="flex h-56 animate-pulse overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div className="w-20 bg-surface-2" />
      <div className="flex-1 space-y-3 p-5">
        <div className="h-3 w-20 rounded bg-surface-2" />
        <div className="h-6 w-3/4 rounded bg-surface-2" />
        <div className="h-3 w-1/2 rounded bg-surface-2" />
        <div className="h-3 w-1/3 rounded bg-surface-2" />
      </div>
    </div>
  );
}
