import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { formatDateTime, pluralize } from '../../lib/format';
import type { SupportRequest } from '../../lib/types';

/** "Group booking · Big Gig · 40 tickets" or "General question". */
export function requestTitle(request: SupportRequest): string {
  const parts = [request.kind === 'BULK_BOOKING' ? 'Group booking' : 'General question'];
  if (request.event) parts.push(request.event.name);
  if (request.tickets) parts.push(pluralize(request.tickets, 'ticket'));
  return parts.join(' · ');
}

const STATUS = {
  OPEN: { text: 'Open', className: 'bg-accent/15 text-ink' },
  RESOLVED: { text: 'Resolved', className: 'bg-success/15 text-success' },
  CLOSED: { text: 'Closed', className: 'bg-surface-2 text-muted' },
} as const;

export function StatusBadge({ status }: { status: SupportRequest['status'] }) {
  const { text, className } = STATUS[status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}>{text}</span>
  );
}

/** Title, status and who the tickets are for. */
export function RequestHeader({ request }: { request: SupportRequest }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{requestTitle(request)}</h3>
        <StatusBadge status={request.status} />
      </div>
      <p className="text-xs text-muted">
        Sent {formatDateTime(request.createdAt)}
        {request.contactEmail && (
          <>
            {' · '}
            <span>For {request.contactEmail}</span>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * The opening message and every reply, oldest first. `viewer` decides the labels:
 * customers see "You" and "Support"; staff see "Customer" and the agent's name.
 */
export function Conversation({
  request,
  viewer,
}: {
  request: SupportRequest;
  viewer: 'customer' | 'staff';
}) {
  const label = (fromStaff: boolean, author: string) => {
    if (viewer === 'customer') return fromStaff ? 'Support' : 'You';
    return fromStaff ? author : 'Customer';
  };
  const entries = [
    {
      id: 'opening',
      body: request.message,
      fromStaff: false,
      author: request.user.name,
      createdAt: request.createdAt,
    },
    ...request.messages.map((m) => ({ ...m, author: m.author.name })),
  ];
  return (
    <ul aria-label="Conversation" className="space-y-2">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
            entry.fromStaff
              ? 'border border-line bg-surface-2'
              : 'ml-auto border border-accent/30 bg-accent/10'
          }`}
        >
          <p className="mb-0.5 text-xs font-bold text-muted">
            {label(entry.fromStaff, entry.author)}
          </p>
          <p className="whitespace-pre-line">{entry.body}</p>
        </li>
      ))}
    </ul>
  );
}

export const textAreaClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 aria-invalid:border-danger';

/** A labelled text box with a send button; clears itself once the message is sent. */
export function MessageBox({
  label,
  button,
  placeholder,
  sending,
  onSend,
}: {
  label: string;
  button: string;
  placeholder?: string;
  sending: boolean;
  onSend: (body: string) => Promise<unknown>;
}) {
  const id = useId();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return setError('Write a message first');
    setError(undefined);
    try {
      await onSend(text);
      setBody('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={placeholder ?? `${label}…`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={textAreaClass}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="secondary" loading={sending} className="py-2">
        {button}
      </Button>
    </form>
  );
}
