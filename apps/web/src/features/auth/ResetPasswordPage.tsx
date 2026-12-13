import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { api, ApiError } from '../../lib/api';
import { applyApiError } from '../../lib/form-errors';
import { resetPasswordSchema } from './auth.schemas';
import { AuthLayout } from './AuthLayout';

/** Opened from the emailed link: /reset-password?token=… */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const { register, handleSubmit, setError, formState } = useForm<{ password: string }>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(undefined);
    try {
      await api.post('/api/auth/reset-password', { token, password });
      setDone(true);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_TOKEN') setExpired(error.message);
      else setFormError(applyApiError(error, setError));
    }
  });

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be logged out everywhere else.">
      {done ? (
        <div className="space-y-5">
          <Alert tone="success">Password changed. Log in with your new password.</Alert>
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Log in
          </Link>
        </div>
      ) : expired ? (
        <div className="space-y-5">
          <Alert>{expired}</Alert>
          <Link to="/forgot-password" className="font-semibold text-accent hover:underline">
            Ask for a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {formError && <Alert>{formError}</Alert>}
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={formState.errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" loading={formState.isSubmitting} className="w-full">
            Save new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
