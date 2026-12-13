import { formatDateTime, pluralize } from '../../lib/format';
import type { SupportRequest } from '../../lib/types';

/** "Group booking · Big Gig · 40 tickets" or "General question". */
export function requestTitle(request: SupportRequest): string {
  const parts = [request.kind === 'BULK_BOOKING' ? 'Group booking' : 'General question'];
  if (request.event) parts.push(request.event.name);
  if (request.tickets) parts.push(pluralize(request.tickets, 'ticket'));
  return parts.join(' · ');
}

export function StatusBadge({ status }: { status: SupportRequest['status'] }) {
  const open = status === 'OPEN';
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
        open ? 'bg-accent/15 text-ink' : 'bg-success/15 text-success'
      }`}
    >
      {open ? 'Open' : 'Resolved'}
    </span>
  );
}

/** What was asked, when, and support's reply if there is one. */
export function RequestBody({ request }: { request: SupportRequest }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{requestTitle(request)}</h3>
        <StatusBadge status={request.status} />
      </div>
      <p className="text-xs text-muted">Sent {formatDateTime(request.createdAt)}</p>
      <p className="whitespace-pre-line text-sm">{request.message}</p>
      {request.response && (
        <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-sm">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">
            Reply from support
          </p>
          <p className="whitespace-pre-line">{request.response}</p>
        </div>
      )}
    </>
  );
}

export const textAreaClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 aria-invalid:border-danger';
