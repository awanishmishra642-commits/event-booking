import { RotateCw } from 'lucide-react';
import { Button } from './ui/Button';

export function ErrorState({
  title,
  error,
  onRetry,
  retrying,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
}) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-3xl border border-danger/30 bg-danger/5 px-6 py-12 text-center"
    >
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{message}</p>
      <Button variant="secondary" onClick={onRetry} loading={retrying} className="mt-5">
        <RotateCw aria-hidden className="size-4" /> Try again
      </Button>
    </div>
  );
}
