import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toaster';
import type { TicketEvent } from '../../lib/types';
import { useDeleteEvent } from './useAdminEvents';

export function DeleteEventDialog({ event, onClose }: { event: TicketEvent; onClose: () => void }) {
  const remove = useDeleteEvent(event.id);
  const toast = useToast();
  return (
    <Dialog role="alertdialog" label={`Delete ${event.name}?`} onClose={onClose}>
      <div className="p-6 sm:p-8">
        <h2 className="pr-8 text-2xl font-extrabold">Delete {event.name}?</h2>
        <p className="mt-2 text-muted">
          It disappears from the events list, its confirmed bookings will be cancelled and customers
          see them as cancelled. The code <span className="font-mono">{event.code}</span> stays
          reserved.
        </p>
        {remove.isError && (
          <div className="mt-4">
            <Alert>{remove.error.message}</Alert>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="danger"
            loading={remove.isPending}
            className="flex-1"
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => {
                  toast('Event deleted');
                  onClose();
                },
              })
            }
          >
            Delete event
          </Button>
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Keep event
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
