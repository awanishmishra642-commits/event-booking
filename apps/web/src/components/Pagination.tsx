import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const button =
    'inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-4">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className={button}
      >
        <ChevronLeft aria-hidden className="size-5" />
      </button>
      <span className="text-sm font-semibold" aria-live="polite">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className={button}
      >
        <ChevronRight aria-hidden className="size-5" />
      </button>
    </nav>
  );
}
