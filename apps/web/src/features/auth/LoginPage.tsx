import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { applyApiError } from '../../lib/form-errors';
import { loginSchema, type LoginValues } from './auth.schemas';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';

export function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const [formError, setFormError] = useState<string>();
  const { register, handleSubmit, setError, formState } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  // On success the GuestOnly guard sends the user on to where they were heading.
  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      await login(values);
    } catch (error) {
      setFormError(applyApiError(error, setError));
    }
  });

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to book tickets and manage your bookings.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={formState.errors.email?.message}
          {...register('email')}
        />
        <div>
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={formState.errors.password?.message}
            {...register('password')}
          />
          <Link
            to="/forgot-password"
            className="mt-1.5 inline-block text-sm font-semibold text-accent hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <div className="flex items-start gap-2.5 text-sm">
          <input
            id="remember-me"
            type="checkbox"
            aria-describedby="remember-me-hint"
            className="mt-0.5 size-4 cursor-pointer rounded border-line accent-accent"
            {...register('rememberMe')}
          />
          <div>
            <label htmlFor="remember-me" className="cursor-pointer font-medium">
              Remember me
            </label>
            <p id="remember-me-hint" className="text-muted">
              Stay logged in for 30 days. Leave it off on shared computers.
            </p>
          </div>
        </div>
        <Button type="submit" loading={formState.isSubmitting} className="w-full">
          Log in
        </Button>
        <p className="text-center text-sm text-muted">
          New here?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-semibold text-accent hover:underline"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
