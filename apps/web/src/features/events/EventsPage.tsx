import { CalendarX2, SearchX } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Pagination } from '../../components/Pagination';
import { Button } from '../../components/ui/Button';
import { pluralize } from '../../lib/format';
import type { TicketEvent } from '../../lib/types';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../bookings/BookingDialog';
import { EventCard, EventCardSkeleton } from './EventCard';
import { EventFilters } from './EventFilters';
import { useEventFilters } from './useEventFilters';
import { useEventSearch } from './useEventSearch';

export function EventsPage() {
  const { user } = useAuth();
  const { filters, page, hasFilters, setFilter, setPage, clear } = useEventFilters();
  const search = useEventSearch(filters, page);
  const firstName = user?.name.split(' ')[0];
  const [booking, setBooking] = useState<TicketEvent | null>(null);

  return (
    <div className="space-y-8">
      <header>
        <p className="font-semibold text-accent">Hi {firstName} 👋</p>
        <h1 className="mt-1 text-4xl font-extrabold sm:text-5xl">Upcoming events</h1>
        <p className="mt-2 text-lg text-muted">Find something worth leaving the house for.</p>
      </header>

      <EventFilters filters={filters} onChange={setFilter} />

      <section aria-label="Results" aria-busy={search.isFetching} className="space-y-6">
        {search.isError ? (
          <ErrorState
            title="Couldn't load events"
            error={search.error}
            onRetry={() => search.refetch()}
            retrying={search.isFetching}
          />
        ) : search.isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        ) : search.data.data.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={<SearchX className="size-7" />} title="No events match your search">
              <p>Try fewer filters or a different search.</p>
              <Button variant="secondary" onClick={clear} className="mt-5">
                Clear filters
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon={<CalendarX2 className="size-7" />} title="No upcoming events yet">
              New events appear here as soon as they're announced.
            </EmptyState>
          )
        ) : (
          <>
            <p className="text-sm text-muted">{pluralize(search.data.meta.total, 'event')}</p>
            <div
              className={`grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${search.isPlaceholderData ? 'opacity-60' : ''}`}
            >
              {search.data.data.map((event) => (
                <EventCard key={event.id} event={event} onBook={setBooking} />
              ))}
            </div>
            <Pagination page={page} totalPages={search.data.meta.totalPages} onChange={setPage} />
          </>
        )}
      </section>

      {booking && <BookingDialog event={booking} onClose={() => setBooking(null)} />}
    </div>
  );
}
