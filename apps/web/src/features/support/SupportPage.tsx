import { CircleCheck, LifeBuoy } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';
import { useForm, useWatch, type Path } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField } from '../../components/ui/SelectField';
import { Spinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import { applyApiError } from '../../lib/form-errors';
import type { SupportRequest } from '../../lib/types';
import { useAuth } from '../auth/AuthContext';
import { Conversation, MessageBox, RequestHeader, textAreaClass } from './RequestSummary';
import { SUPPORT_TEMPLATES, supportFormSchema, type SupportFormValues } from './support.schema';
import {
  useCreateSupportRequest,
  useEventChoices,
  useMySupportRequests,
  useSendSupportMessage,
  useSupportFeedback,
} from './useSupport';

function SupportForm() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const preselected = params.get('event') ?? '';
  const events = useEventChoices();
  const create = useCreateSupportRequest();
  const toast = useToast();
  const [formError, setFormError] = useState<string>();
  const defaults: SupportFormValues = {
    kind: preselected ? 'BULK_BOOKING' : 'GENERAL',
    eventId: preselected,
    tickets: '11',
    contactEmail: user?.email ?? '',
    message: '',
  };
  const { register, handleSubmit, setError, clearErrors, control, reset, setValue, formState } =
    useForm<SupportFormValues>({ defaultValues: defaults });
  const kind = useWatch({ control, name: 'kind' });
  const errors = formState.errors;

  // The event list arrives after the first render: select the event the user came from.
  useEffect(() => {
    if (preselected && events.data) setValue('eventId', preselected);
  }, [preselected, events.data, setValue]);

  const applyTemplate = (template: (typeof SUPPORT_TEMPLATES)[number]) => {
    setValue('kind', template.kind);
    setValue('message', template.message);
    clearErrors();
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    const parsed = supportFormSchema.safeParse(values);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue, i) =>
        setError(
          issue.path.join('.') as Path<SupportFormValues>,
          { message: issue.message },
          { shouldFocus: i === 0 },
        ),
      );
      return;
    }
    try {
      await create.mutateAsync(parsed.data);
      reset({ ...defaults, kind: 'GENERAL', eventId: '' });
      toast("Request sent. We'll reply here.");
    } catch (error) {
      setFormError(applyApiError(error, setError));
    }
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-7"
    >
      {formError && <Alert>{formError}</Alert>}
      <div>
        <p className="mb-2 text-sm font-medium">Start from a template</p>
        <div className="flex flex-wrap gap-2">
          {SUPPORT_TEMPLATES.map((template) => (
            <button
              key={template.label}
              type="button"
              onClick={() => applyTemplate(template)}
              className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold transition hover:bg-surface-2"
            >
              {template.label}
            </button>
          ))}
        </div>
      </div>
      <SelectField label="What do you need?" {...register('kind')}>
        <option value="BULK_BOOKING">A group booking (more than 10 tickets)</option>
        <option value="GENERAL">Help with something else</option>
      </SelectField>
      {kind === 'BULK_BOOKING' && (
        <>
          <div className="grid gap-5 sm:grid-cols-[1fr_10rem]">
            <SelectField label="Event" error={errors.eventId?.message} {...register('eventId')}>
              <option value="">{events.isPending ? 'Loading events…' : 'Choose an event'}</option>
              {events.data?.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Tickets"
              type="number"
              inputMode="numeric"
              min={11}
              error={errors.tickets?.message}
              {...register('tickets')}
            />
          </div>
          <div>
            <TextField
              label="Account email"
              type="email"
              autoComplete="email"
              error={errors.contactEmail?.message}
              {...(!errors.contactEmail && { 'aria-describedby': 'contact-email-hint' })}
              {...register('contactEmail')}
            />
            {!errors.contactEmail && (
              <p id="contact-email-hint" className="mt-1.5 text-sm text-muted">
                We book the tickets on this Stubly account, so they show in its My bookings. Leave
                it empty to use your own.
              </p>
            )}
          </div>
        </>
      )}
      <div>
        <label htmlFor="support-message" className="mb-1.5 block text-sm font-medium">
          Message
        </label>
        <textarea
          id="support-message"
          rows={4}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? 'support-message-error' : undefined}
          placeholder={
            kind === 'BULK_BOOKING' ? 'Who is coming, any seating needs…' : 'How can we help?'
          }
          className={textAreaClass}
          {...register('message')}
        />
        {errors.message && (
          <p id="support-message-error" className="mt-1.5 text-sm text-danger">
            {errors.message.message}
          </p>
        )}
      </div>
      <Button type="submit" loading={create.isPending}>
        Send request
      </Button>
    </form>
  );
}

/** Once support resolves a request: did it help? Yes closes it, no reopens it. */
function Feedback({ request }: { request: SupportRequest }) {
  const feedback = useSupportFeedback();
  const [reopening, setReopening] = useState(false);
  const [why, setWhy] = useState('');
  const [error, setError] = useState<string>();
  const send = (resolved: boolean, message?: string) =>
    feedback.mutate(
      { id: request.id, resolved, message: message?.trim() || undefined },
      { onError: (e) => setError(e.message) },
    );
  const reopen = (e: FormEvent) => {
    e.preventDefault();
    send(false, why);
  };

  return (
    <div className="space-y-3 rounded-xl border border-success/40 bg-success/10 p-3.5">
      <p className="font-semibold">Did this solve your problem?</p>
      {error && <Alert>{error}</Alert>}
      {reopening ? (
        <form onSubmit={reopen} className="space-y-2">
          <label htmlFor={`why-${request.id}`} className="block text-sm font-medium">
            What&apos;s still wrong?
          </label>
          <textarea
            id={`why-${request.id}`}
            rows={2}
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            className={textAreaClass}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={feedback.isPending} className="py-2">
              Reopen request
            </Button>
            <Button variant="ghost" className="py-2" onClick={() => setReopening(false)}>
              Back
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button loading={feedback.isPending} className="py-2" onClick={() => send(true)}>
            Yes, it&apos;s solved
          </Button>
          <Button variant="secondary" className="py-2" onClick={() => setReopening(true)}>
            No, reopen it
          </Button>
        </div>
      )}
    </div>
  );
}

function MyRequest({ request }: { request: SupportRequest }) {
  const sendMessage = useSendSupportMessage();
  return (
    <li className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <RequestHeader request={request} />
      {request.bookingId && (
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-success">
          <CircleCheck aria-hidden className="size-4" />
          Support booked these tickets.{' '}
          <Link to="/bookings" className="underline">
            See My bookings
          </Link>
        </p>
      )}
      <Conversation request={request} viewer="customer" />
      {request.status === 'OPEN' && (
        <MessageBox
          label="Your message"
          button="Send"
          placeholder="Write to support…"
          sending={sendMessage.isPending}
          onSend={(body) => sendMessage.mutateAsync({ id: request.id, body })}
        />
      )}
      {request.status === 'RESOLVED' && <Feedback request={request} />}
    </li>
  );
}

export function SupportPage() {
  const [page, setPage] = useState(1);
  const mine = useMySupportRequests(page);
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-4xl font-extrabold sm:text-5xl">Contact support</h1>
        <p className="mt-2 text-lg text-muted">
          Booking for a group, or stuck on something? Our team will reply here.
        </p>
      </header>

      <SupportForm />

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Your requests</h2>
        {mine.isError ? (
          <ErrorState
            title="Couldn't load your requests"
            error={mine.error}
            onRetry={() => mine.refetch()}
            retrying={mine.isFetching}
          />
        ) : mine.isPending ? (
          <Spinner className="size-6 text-accent" label="Loading your requests…" />
        ) : mine.data.meta.total === 0 ? (
          <EmptyState icon={<LifeBuoy className="size-7" />} title="No requests yet.">
            <p>Anything you send us shows up here, with our replies.</p>
          </EmptyState>
        ) : (
          <div className="space-y-6">
            <ul aria-label="Your requests" className="space-y-3">
              {mine.data.data.map((request) => (
                <MyRequest key={request.id} request={request} />
              ))}
            </ul>
            <Pagination
              page={mine.data.meta.page}
              totalPages={mine.data.meta.totalPages}
              onChange={setPage}
            />
          </div>
        )}
      </section>
    </div>
  );
}
