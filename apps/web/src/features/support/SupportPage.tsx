import { LifeBuoy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch, type Path } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField } from '../../components/ui/SelectField';
import { Spinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import { applyApiError } from '../../lib/form-errors';
import { RequestBody, textAreaClass } from './RequestSummary';
import { supportFormSchema, type SupportFormValues } from './support.schema';
import { useCreateSupportRequest, useEventChoices, useMySupportRequests } from './useSupport';

function SupportForm() {
  const [params] = useSearchParams();
  const preselected = params.get('event') ?? '';
  const events = useEventChoices();
  const create = useCreateSupportRequest();
  const toast = useToast();
  const [formError, setFormError] = useState<string>();
  const { register, handleSubmit, setError, control, reset, setValue, formState } =
    useForm<SupportFormValues>({
      defaultValues: {
        kind: preselected ? 'BULK_BOOKING' : 'GENERAL',
        eventId: preselected,
        tickets: '11',
        message: '',
      },
    });
  const kind = useWatch({ control, name: 'kind' });
  const errors = formState.errors;

  // The event list arrives after the first render: select the event the user came from.
  useEffect(() => {
    if (preselected && events.data) setValue('eventId', preselected);
  }, [preselected, events.data, setValue]);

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
      reset({ kind: 'GENERAL', eventId: '', tickets: '11', message: '' });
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
      <SelectField label="What do you need?" {...register('kind')}>
        <option value="BULK_BOOKING">A group booking (more than 10 tickets)</option>
        <option value="GENERAL">Help with something else</option>
      </SelectField>
      {kind === 'BULK_BOOKING' && (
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

export function SupportPage() {
  const mine = useMySupportRequests();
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
        ) : mine.data.length === 0 ? (
          <EmptyState icon={<LifeBuoy className="size-7" />} title="No requests yet.">
            <p>Anything you send us shows up here, with our reply.</p>
          </EmptyState>
        ) : (
          <ul aria-label="Your requests" className="space-y-3">
            {mine.data.map((request) => (
              <li
                key={request.id}
                className="space-y-2 rounded-2xl border border-line bg-surface p-4 sm:p-5"
              >
                <RequestBody request={request} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
