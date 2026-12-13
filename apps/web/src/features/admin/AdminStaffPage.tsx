import { RemoveAgentDialog } from './RemoveAgentDialog';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorState } from '../../components/ErrorState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useToast } from '../../components/ui/Toaster';
import { applyApiError } from '../../lib/form-errors';
import type { User } from '../../lib/types';
import { registerSchema, type RegisterValues } from '../auth/auth.schemas';
import { AdminTabs } from './AdminTabs';
import { useCreateSupportAgent, useStaff } from './useStaff';

function RoleBadge({ role }: { role: User['role'] }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
        role === 'ADMIN' ? 'bg-ink/10 text-ink' : 'bg-accent/15 text-ink'
      }`}
    >
      {role === 'ADMIN' ? 'Admin' : 'Support'}
    </span>
  );
}

function AddAgentForm() {
  const create = useCreateSupportAgent();
  const toast = useToast();
  const [formError, setFormError] = useState<string>();
  const { register, handleSubmit, setError, reset, formState } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const agent = await create.mutateAsync(values);
      reset();
      toast(`${agent.name} can now log in and answer support requests.`);
    } catch (error) {
      setFormError(applyApiError(error, setError, { EMAIL_TAKEN: 'email' }));
    }
  });

  return (
    <form
      aria-label="Add a support agent"
      onSubmit={onSubmit}
      noValidate
      className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-7"
    >
      <div>
        <h2 className="text-xl font-bold">Add a support agent</h2>
        <p className="mt-1 text-sm text-muted">
          They can answer group bookings and questions in the Inbox. Share the temporary password
          with them privately.
        </p>
      </div>
      {formError && <Alert>{formError}</Alert>}
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField
          label="Name"
          autoComplete="off"
          error={formState.errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          error={formState.errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Temporary password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={formState.errors.password?.message}
          {...register('password')}
        />
      </div>
      <Button type="submit" loading={formState.isSubmitting}>
        Add agent
      </Button>
    </form>
  );
}

/** /admin/staff: who works here, and adding support agents. */
export function AdminStaffPage() {
  const staff = useStaff();
  const [removing, setRemoving] = useState<User>();
  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <AdminTabs />
        <div>
          <p className="font-semibold text-accent">Admin</p>
          <h1 className="mt-1 text-4xl font-extrabold sm:text-5xl">Support staff</h1>
          <p className="mt-2 text-lg text-muted">Admins and the agents who answer customers.</p>
        </div>
      </header>

      <AddAgentForm />

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Team</h2>
        {staff.isError ? (
          <ErrorState
            title="Couldn't load the team"
            error={staff.error}
            onRetry={() => staff.refetch()}
            retrying={staff.isFetching}
          />
        ) : staff.isPending ? (
          <Spinner className="size-6 text-accent" label="Loading the team…" />
        ) : (
          <ul
            aria-label="Team"
            className="divide-y divide-line rounded-2xl border border-line bg-surface"
          >
            {staff.data.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="font-semibold">{member.name}</span>
                <span className="text-sm text-muted">{member.email}</span>
                <span className="ml-auto flex items-center gap-2">
                  <RoleBadge role={member.role} />
                  {member.role === 'SUPPORT' && (
                    <Button
                      variant="ghost"
                      className="px-3 py-1.5 text-sm"
                      aria-label={`Remove ${member.name}`}
                      onClick={() => setRemoving(member)}
                    >
                      Remove
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {removing && <RemoveAgentDialog agent={removing} onClose={() => setRemoving(undefined)} />}
    </div>
  );
}
