import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import { CATEGORY_LABELS } from '../../lib/format';
import { applyApiError } from '../../lib/form-errors';
import { COMMON_TIME_ZONES } from '../../lib/timezone';
import { EVENT_CATEGORIES, type TicketEvent } from '../../lib/types';
import {
  emptyEventForm,
  eventFormSchema,
  toFormValues,
  toPayload,
  type EventFormValues,
  type EventPayload,
} from './event-form.schema';
import { useCreateEvent, useUpdateEvent } from './useAdminEvents';

/** The common zones, plus the event's own zone if it is not one of them. */
function timeZoneOptions(current?: string) {
  if (!current || COMMON_TIME_ZONES.some((zone) => zone.value === current)) {
    return COMMON_TIME_ZONES;
  }
  return [{ value: current, label: current }, ...COMMON_TIME_ZONES];
}

/** Create a new event, or edit `event` (only the fields the admin changed are sent). */
export function EventFormDialog({ event, onClose }: { event?: TicketEvent; onClose: () => void }) {
  const editing = Boolean(event);
  const toast = useToast();
  const create = useCreateEvent();
  const update = useUpdateEvent(event?.id ?? '');
  const [formError, setFormError] = useState<string>();
  const { register, handleSubmit, setError, formState } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: event ? toFormValues(event) : emptyEventForm,
  });
  const { errors, dirtyFields, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      if (editing) {
        const payload = toPayload(values);
        const changed = new Set(Object.keys(dirtyFields) as (keyof EventPayload)[]);
        // The start instant depends on both the typed time and the zone: send them together.
        if (changed.has('startsAt') || changed.has('timezone')) {
          changed.add('startsAt').add('timezone');
        }
        const patch = Object.fromEntries(
          [...changed].map((key) => [key, payload[key]]),
        ) as Partial<EventPayload>;
        if (Object.keys(patch).length > 0) {
          await update.mutateAsync(patch);
          toast('Event updated');
        }
      } else {
        await create.mutateAsync(toPayload(values));
        toast('Event created');
      }
      onClose();
    } catch (error) {
      setFormError(applyApiError(error, setError, { EVENT_CODE_TAKEN: 'code' }));
    }
  });

  return (
    <Dialog label={editing ? 'Edit event' : 'New event'} onClose={onClose} className="sm:max-w-xl">
      <form onSubmit={onSubmit} noValidate className="p-6 sm:p-8">
        <h2 className="pr-8 text-2xl font-extrabold">{editing ? 'Edit event' : 'New event'}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2">
              <Alert>{formError}</Alert>
            </div>
          )}
          <TextField
            label="Code"
            placeholder="JAZZ-2030"
            autoCapitalize="characters"
            error={errors.code?.message}
            {...register('code')}
          />
          <SelectField label="Category" error={errors.category?.message} {...register('category')}>
            <option value="">Choose…</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Name"
            className="sm:col-span-2"
            error={errors.name?.message}
            {...register('name')}
          />
          <TextField
            label="Venue"
            className="sm:col-span-2"
            error={errors.venue?.message}
            {...register('venue')}
          />
          <TextField
            label="Starts at"
            type="datetime-local"
            error={errors.startsAt?.message}
            {...register('startsAt')}
          />
          <SelectField label="Time zone" error={errors.timezone?.message} {...register('timezone')}>
            {timeZoneOptions(event?.timezone).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <p className="-mt-2 text-xs text-muted sm:col-span-2">
            Enter the start time as it reads at the venue.
          </p>
          <TextField
            label="Price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            placeholder="0 for free"
            error={errors.price?.message}
            {...register('price')}
          />
          <TextField
            label="Seats"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            error={errors.seatsAvailable?.message}
            {...register('seatsAvailable')}
          />
        </div>
        <div className="mt-8 flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" loading={isSubmitting} className="flex-1">
            {editing ? 'Save changes' : 'Create event'}
          </Button>
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
