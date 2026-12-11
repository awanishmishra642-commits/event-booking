import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="font-display text-7xl font-extrabold text-accent">404</p>
        <h1 className="mt-4 text-2xl font-bold">This page has no ticket</h1>
        <p className="mt-2 text-muted">The page you are looking for doesn't exist.</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-accent hover:underline">
          Back to events
        </Link>
      </div>
    </main>
  );
}
