import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import { pluralize } from '../../lib/format';
import type { TicketEvent } from '../../lib/types';
import { useAddSeats } from './useAdminEvents';

function validateSeats(raw: string): string | undefined {
  if (raw.trim() === '') return 'Enter the number of seats to add';
  const seats = Number(raw);
  if (!Number.isInteger(seats)) return 'Seats must be a whole number';
  if (seats < 1) return 'Add at least 1 seat';
  return undefined;
}

export function AddSeatsDialog({ event, onClose }: { event: TicketEvent; onClose: () => void }) {
  const [seats, setSeats] = useState('');
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const addSeats = useAddSeats(event.id);
  const toast = useToast();
  const count = Number(seats);
  const valid = !validateSeats(seats);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = validateSeats(seats);
    setError(problem);
    if (problem) return input.current?.focus();
    addSeats.mutate(count, {
      onSuccess: () => {
        toast(`Added ${pluralize(count, 'seat')} to ${event.name}`);
        onClose();
      },
    });
  };

  return (
    <Dialog label="Add seats" onClose={onClose} initialFocus={input}>
      <form onSubmit={submit} noValidate className="p-6 sm:p-8">
        <h2 className="pr-8 text-2xl font-extrabold">Add seats</h2>
        <p className="mt-1 text-muted">{event.name}</p>
        <div className="mt-6 space-y-4">
          {addSeats.isError && <Alert>{addSeats.error.message}</Alert>}
          <TextField
            ref={input}
            label="Seats to add"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={seats}
            onChange={(e) => {
              setError(undefined);
              setSeats(e.target.value);
            }}
            error={error}
          />
          <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm font-semibold">
            {valid
              ? `${event.seatsAvailable} → ${event.seatsAvailable + count} seats`
              : `${pluralize(event.seatsAvailable, 'seat')} available now`}
          </p>
          <Button type="submit" loading={addSeats.isPending} className="w-full">
            Add seats
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
