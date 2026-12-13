import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toaster';
import type { User } from '../../lib/types';
import { useRemoveSupportAgent } from './useStaff';

export function RemoveAgentDialog({ agent, onClose }: { agent: User; onClose: () => void }) {
  const remove = useRemoveSupportAgent();
  const toast = useToast();
  return (
    <Dialog role="alertdialog" label={`Remove ${agent.name}?`} onClose={onClose}>
      <div className="p-6 sm:p-8">
        <h2 className="pr-8 text-2xl font-extrabold">Remove {agent.name}?</h2>
        <p className="mt-2 text-muted">
          They lose access to the support inbox and are logged out everywhere right away. Their
          account stays, as a normal customer account.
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
              remove.mutate(agent.id, {
                onSuccess: () => {
                  toast(`${agent.name} is no longer on the support team.`);
                  onClose();
                },
              })
            }
          >
            Remove agent
          </Button>
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Keep them
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
