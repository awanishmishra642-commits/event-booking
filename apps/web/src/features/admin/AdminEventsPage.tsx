import { CalendarPlus, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Pagination } from '../../components/Pagination';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import {
  CATEGORY_LABELS,
  CATEGORY_STYLES,
  formatDateTime,
  formatPrice,
  pluralize,
} from '../../lib/format';
import type { TicketEvent } from '../../lib/types';
import { AddSeatsDialog } from './AddSeatsDialog';
import { AdminTabs } from './AdminTabs';
import { DeleteEventDialog } from './DeleteEventDialog';
import { EventFormDialog } from './EventFormDialog';
import { useAdminEvents } from './useAdminEvents';

type Modal = { kind: 'create' } | { kind: 'edit' | 'seats' | 'delete'; event: TicketEvent } | null;

const iconButton = 'rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-ink';

export function AdminEventsPage() {
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<Modal>(null);
  const events = useAdminEvents(page);
  const close = () => setModal(null);

  return (
    <div className="space-y-8">
      <AdminTabs />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-semibold text-accent">Admin</p>
          <h1 className="mt-1 text-4xl font-extrabold sm:text-5xl">Manage events</h1>
          {events.data && (
            <p className="mt-2 text-lg text-muted">
              {pluralize(events.data.meta.total, 'upcoming event')}
            </p>
          )}
        </div>
        <Button onClick={() => setModal({ kind: 'create' })}>
          <Plus aria-hidden className="size-4" /> New event
        </Button>
      </header>

      {events.isError ? (
        <ErrorState
          title="Couldn't load events"
          error={events.error}
          onRetry={() => events.refetch()}
          retrying={events.isFetching}
        />
      ) : events.isPending ? (
        <Spinner className="size-6 text-accent" label="Loading events…" />
      ) : events.data.data.length === 0 ? (
        <EmptyState icon={<CalendarPlus className="size-7" />} title="No upcoming events">
          Create the first one with <strong>New event</strong>.
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line bg-surface-2/60 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3">
                    When
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Venue
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Seats
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.data.data.map((event) => (
                  <tr key={event.id} className="transition hover:bg-surface-2/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={`${CATEGORY_STYLES[event.category].bg} h-9 w-1.5 rounded-full`}
                        />
                        <div>
                          <p className="font-semibold">{event.name}</p>
                          <p className="text-xs text-muted">
                            <span className="font-mono">{event.code}</span> ·{' '}
                            {CATEGORY_LABELS[event.category]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">
                      {formatDateTime(event.startsAt, event.timezone)}
                    </td>
                    <td className="px-4 py-3 text-muted">{event.venue}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatPrice(event.price)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${event.seatsAvailable === 0 ? 'text-danger' : ''}`}
                    >
                      {event.seatsAvailable}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${event.name}`}
                          title="Edit"
                          className={iconButton}
                          onClick={() => setModal({ kind: 'edit', event })}
                        >
                          <Pencil aria-hidden className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Add seats to ${event.name}`}
                          title="Add seats"
                          className={iconButton}
                          onClick={() => setModal({ kind: 'seats', event })}
                        >
                          <Users aria-hidden className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${event.name}`}
                          title="Delete"
                          className={`${iconButton} hover:!bg-danger/10 hover:!text-danger`}
                          onClick={() => setModal({ kind: 'delete', event })}
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={events.data.meta.totalPages} onChange={setPage} />
        </>
      )}

      {modal?.kind === 'create' && <EventFormDialog onClose={close} />}
      {modal?.kind === 'edit' && <EventFormDialog event={modal.event} onClose={close} />}
      {modal?.kind === 'seats' && <AddSeatsDialog event={modal.event} onClose={close} />}
      {modal?.kind === 'delete' && <DeleteEventDialog event={modal.event} onClose={close} />}
    </div>
  );
}
