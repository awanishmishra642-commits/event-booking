import { CircleCheck, Inbox } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toaster';
import type { SupportRequest, SupportRequestStatus } from '../../lib/types';
import { Conversation, MessageBox, RequestHeader } from './RequestSummary';
import {
  useBookSupportRequest,
  useResolveSupportRequest,
  useSendSupportMessage,
  useSupportInbox,
} from './useSupport';

function InboxRequest({ request }: { request: SupportRequest }) {
  const sendMessage = useSendSupportMessage();
  const resolve = useResolveSupportRequest();
  const book = useBookSupportRequest();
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
      {(canBook || request.status === 'OPEN') && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {canBook && (
            <Button
              loading={book.isPending}
              className="py-2"
              onClick={() => {
                setError(undefined);
                book.mutate(request.id, {
                  onSuccess: () => toast(`Booked. ${request.user.name} can see it in My bookings.`),
                  onError: (e) => setError(e.message),
                });
              }}
            >
              Book {request.tickets} tickets on {request.contactEmail}
            </Button>
          )}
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
  const inbox = useSupportInbox(status);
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
            onClick={() => setStatus(t.status)}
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
        ) : inbox.data.length === 0 ? (
          <EmptyState icon={<Inbox className="size-7" />} title={tab.empty} />
        ) : (
          <ul aria-label={label} className="space-y-3">
            {inbox.data.map((request) => (
              <InboxRequest key={request.id} request={request} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
