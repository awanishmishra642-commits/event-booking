import { CircleCheck, Inbox } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import type { SupportRequest, SupportRequestStatus } from '../../lib/types';
import { Conversation, MessageBox, RequestHeader } from './RequestSummary';
import {
  useBookSupportRequest,
  useResolveSupportRequest,
  useSendSupportMessage,
  useSupportInbox,
} from './useSupport';

/**
 * Books a group request: prefilled with the tickets asked for and the account named
 * (else the requester's own), so support can book what was agreed in the chat.
 */
function BookPanel({ request }: { request: SupportRequest }) {
  const book = useBookSupportRequest();
  const toast = useToast();
  const [tickets, setTickets] = useState(String(request.tickets ?? ''));
  const [email, setEmail] = useState(request.contactEmail ?? request.user.email);
  const [ticketsError, setTicketsError] = useState<string>();
  const [error, setError] = useState<string>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const count = Number(tickets);
    if (tickets.trim() === '' || !Number.isInteger(count) || count < 1) {
      return setTicketsError('Book at least 1 ticket');
    }
    setTicketsError(undefined);
    setError(undefined);
    book.mutate(
      { id: request.id, tickets: count, email: email.trim() },
      {
        onSuccess: () => toast(`Booked ${count} tickets. They're in that account's My bookings.`),
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <form
      aria-label="Book tickets"
      onSubmit={submit}
      noValidate
      className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-3.5"
    >
      <p className="text-sm font-semibold">
        Book {request.event?.name ?? 'this event'} for the customer
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <TextField
          label="Tickets to book"
          type="number"
          inputMode="numeric"
          min={1}
          value={tickets}
          onChange={(e) => setTickets(e.target.value)}
          error={ticketsError}
        />
        <TextField
          label="Book on account"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {email.trim().toLowerCase() !== request.user.email.toLowerCase() && (
        <p role="note" className="rounded-lg bg-accent/10 px-3 py-2 text-xs">
          <strong>Not {request.user.name}&apos;s own account.</strong> Check in the chat that{' '}
          {request.user.name} may book for {email.trim() || 'this address'} before booking.
        </p>
      )}
      <p className="text-xs text-muted">
        No per-person limit applies. The booking shows in that account&apos;s My bookings.
      </p>
      <Button type="submit" loading={book.isPending} className="py-2">
        Book tickets
      </Button>
    </form>
  );
}

function InboxRequest({ request }: { request: SupportRequest }) {
  const sendMessage = useSendSupportMessage();
  const resolve = useResolveSupportRequest();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const canBook =
    request.kind === 'BULK_BOOKING' && !request.bookingId && request.status !== 'CLOSED';

  return (
    <li className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="text-sm">
        <span className="font-semibold">{request.user.name}</span>{' '}
        <span className="text-muted">{request.user.email}</span>
      </p>
      <RequestHeader request={request} />
      {request.bookingId && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
          <CircleCheck aria-hidden className="size-4" />
          Tickets booked
        </p>
      )}
      <Conversation request={request} viewer="staff" />
      {error && <Alert>{error}</Alert>}
      {request.status !== 'CLOSED' && (
        <MessageBox
          label={`Reply to ${request.user.name}`}
          button="Send reply"
          sending={sendMessage.isPending}
          onSend={(body) => sendMessage.mutateAsync({ id: request.id, body })}
        />
      )}
      {canBook && <BookPanel request={request} />}
      {request.status === 'OPEN' && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {request.status === 'OPEN' && (
            <Button
              variant="secondary"
              loading={resolve.isPending}
              className="py-2"
              onClick={() => {
                setError(undefined);
                resolve.mutate(request.id, {
                  onSuccess: () =>
                    toast(`Marked as resolved. We'll ask ${request.user.name} if it helped.`),
                  onError: (e) => setError(e.message),
                });
              }}
            >
              Mark as resolved
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

const TABS: { status: SupportRequestStatus; label: string; empty: string }[] = [
  { status: 'OPEN', label: 'Open', empty: 'No open requests. All caught up!' },
  { status: 'RESOLVED', label: 'Resolved', empty: 'Nothing waiting on customers.' },
  { status: 'CLOSED', label: 'Closed', empty: 'Nothing closed yet.' },
];

/** Support staff (and admins) answer customers' requests, oldest first. */
export function SupportInboxPage() {
  const [status, setStatus] = useState<SupportRequestStatus>('OPEN');
  const [page, setPage] = useState(1);
  const inbox = useSupportInbox(status, page);
  const tab = TABS.find((t) => t.status === status)!;
  const label = `${tab.label} requests`;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-4xl font-extrabold sm:text-5xl">Support inbox</h1>
        <p className="mt-2 text-lg text-muted">
          Group bookings and questions from customers, oldest first. Resolved requests wait for the
          customer to confirm.
        </p>
      </header>

      <div role="tablist" aria-label="Request status" className="flex gap-1">
        {TABS.map((t) => (
          <button
            key={t.status}
            type="button"
            role="tab"
            aria-selected={status === t.status}
            onClick={() => {
              setStatus(t.status);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              status === t.status ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section role="tabpanel" aria-label={label}>
        {inbox.isError ? (
          <ErrorState
            title="Couldn't load the inbox"
            error={inbox.error}
            onRetry={() => inbox.refetch()}
            retrying={inbox.isFetching}
          />
        ) : inbox.isPending ? (
          <Spinner className="size-6 text-accent" label="Loading requests…" />
        ) : inbox.data.meta.total === 0 ? (
          <EmptyState icon={<Inbox className="size-7" />} title={tab.empty} />
        ) : (
          <div className="space-y-6">
            <ul aria-label={label} className="space-y-3">
              {inbox.data.data.map((request) => (
                <InboxRequest key={request.id} request={request} />
              ))}
            </ul>
            <Pagination
              page={inbox.data.meta.page}
              totalPages={inbox.data.meta.totalPages}
              onChange={setPage}
            />
          </div>
        )}
      </section>
    </div>
  );
}
