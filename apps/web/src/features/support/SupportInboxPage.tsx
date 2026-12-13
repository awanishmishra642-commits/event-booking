import { Inbox } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toaster';
import type { SupportRequest, SupportRequestStatus } from '../../lib/types';
import { RequestBody, textAreaClass } from './RequestSummary';
import { useResolveSupportRequest, useSupportInbox } from './useSupport';

function ReplyForm({ request }: { request: SupportRequest }) {
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string>();
  const resolve = useResolveSupportRequest();
  const toast = useToast();
  const fieldId = `reply-${request.id}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const response = reply.trim();
    if (!response) return setError('Write a reply for the customer');
    setError(undefined);
    resolve.mutate(
      { id: request.id, response },
      {
        onSuccess: () => toast(`Request resolved. ${request.user.name} can see your reply.`),
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-2 pt-1">
      <label htmlFor={fieldId} className="sr-only">
        Reply to {request.user.name}
      </label>
      <textarea
        id={fieldId}
        rows={2}
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder={`Reply to ${request.user.name}…`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={textAreaClass}
      />
      {error && (
        <p id={`${fieldId}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" loading={resolve.isPending} className="py-2">
        Reply and resolve
      </Button>
    </form>
  );
}

const TABS: { status: SupportRequestStatus; label: string }[] = [
  { status: 'OPEN', label: 'Open' },
  { status: 'RESOLVED', label: 'Resolved' },
];

/** Support staff (and admins) answer customers' requests, oldest first. */
export function SupportInboxPage() {
  const [status, setStatus] = useState<SupportRequestStatus>('OPEN');
  const inbox = useSupportInbox(status);
  const label = status === 'OPEN' ? 'Open requests' : 'Resolved requests';

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-4xl font-extrabold sm:text-5xl">Support inbox</h1>
        <p className="mt-2 text-lg text-muted">
          Group bookings and questions from customers, oldest first.
        </p>
      </header>

      <div role="tablist" aria-label="Request status" className="flex gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            role="tab"
            aria-selected={status === tab.status}
            onClick={() => setStatus(tab.status)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              status === tab.status ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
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
          <EmptyState
            icon={<Inbox className="size-7" />}
            title={status === 'OPEN' ? 'No open requests. All caught up!' : 'Nothing resolved yet.'}
          />
        ) : (
          <ul aria-label={label} className="space-y-3">
            {inbox.data.map((request) => (
              <li
                key={request.id}
                className="space-y-2 rounded-2xl border border-line bg-surface p-4 sm:p-5"
              >
                <p className="text-sm">
                  <span className="font-semibold">{request.user.name}</span>{' '}
                  <span className="text-muted">{request.user.email}</span>
                </p>
                <RequestBody request={request} />
                {request.status === 'OPEN' && <ReplyForm request={request} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
