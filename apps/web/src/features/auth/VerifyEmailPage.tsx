import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Spinner } from '../../components/ui/Spinner';
import { api } from '../../lib/api';
import type { User } from '../../lib/types';
import { useAuth } from './AuthContext';

/** Opened from the emailed link: /verify-email?token=… */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { status, updateUser } = useAuth();
  const [result, setResult] = useState<{ ok: true } | { ok: false; message: string }>();
  const started = useRef(false); // the token works once: never send it twice

  useEffect(() => {
    // Wait until we know who is logged in, so their reminder banner can be updated.
    if (started.current || status === 'loading') return;
    started.current = true;
    api
      .post<{ user: User }>('/api/auth/verify-email', { token: params.get('token') ?? '' })
      .then(({ user }) => {
        updateUser(user);
        setResult({ ok: true });
      })
      .catch((error: Error) => setResult({ ok: false, message: error.message }));
  }, [params, status, updateUser]);

  if (!result) return <Spinner className="size-6 text-accent" label="Confirming your email…" />;
  return (
    <div className="mx-auto max-w-md space-y-4 py-10 text-center">
      <h1 className="text-3xl font-extrabold">
        {result.ok ? 'Email confirmed' : "This link didn't work"}
      </h1>
      <p className="text-muted">
        {result.ok
          ? "Thanks! You're all set to book tickets and contact support."
          : `${result.message} Log in to get a new link from the reminder at the top of the page.`}
      </p>
      <Link to="/" className="inline-block font-semibold text-accent hover:underline">
        Find events
      </Link>
    </div>
  );
}
