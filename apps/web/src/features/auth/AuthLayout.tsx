import type { ReactNode } from 'react';
import { Logo } from '../../components/Logo';

/** Split screen: a bold ticket-themed panel beside the form (panel hidden on small screens). */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-bg lg:flex lg:flex-col lg:justify-between">
        <span className="font-display text-xl font-extrabold">Stubly</span>
        <div className="space-y-6">
          <div className="ticket max-w-sm rotate-[-4deg] rounded-2xl bg-accent p-6 text-accent-ink shadow-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">Admit one</p>
            <p className="mt-2 font-display text-3xl font-extrabold leading-tight">
              Your next night out starts here.
            </p>
            <p className="mt-6 border-t border-dashed border-accent-ink/40 pt-4 text-sm opacity-90">
              Concerts · Conferences · Sports · Theatre
            </p>
          </div>
          <p className="max-w-sm text-bg/70">
            Real-time seat counts, instant booking and cancellation right up to showtime.
          </p>
        </div>
        <span className="text-sm text-bg/50">© {new Date().getFullYear()} Stubly</span>
      </aside>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className="mt-2 text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
