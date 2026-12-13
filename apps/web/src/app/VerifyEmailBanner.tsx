import { MailWarning } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';

/** Reminds a customer who has not confirmed their email yet. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  if (!user || user.emailVerified) return null;

  const resend = () => {
    setState('sending');
    api
      .post('/api/auth/resend-verification')
      .then(() => setState('sent'))
      .catch(() => setState('failed'));
  };

  return (
    <div
      role="status"
      aria-label="Confirm your email"
      className="border-b border-accent/30 bg-accent/10"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm sm:px-6">
        <MailWarning aria-hidden className="size-4 shrink-0 text-accent" />
        <span>
          <strong>Confirm your email</strong> to book tickets. We sent a link to {user.email}.
        </span>
        {state === 'sent' ? (
          <span className="font-semibold">Sent! Check your inbox.</span>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={state === 'sending'}
            className="font-semibold underline underline-offset-2 disabled:opacity-60"
          >
            {state === 'failed' ? "Couldn't send. Try again" : 'Send the link again'}
          </button>
        )}
      </div>
    </div>
  );
}
