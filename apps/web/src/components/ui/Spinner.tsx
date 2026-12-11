export function Spinner({ className = 'size-6', label }: { className?: string; label?: string }) {
  return (
    <span role={label ? 'status' : undefined} className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className={`${className} animate-spin rounded-full border-2 border-current border-t-transparent`}
      />
      {label && <span className="text-sm text-muted">{label}</span>}
    </span>
  );
}

export function FullPageSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner className="size-8 text-accent" label="Loading…" />
    </div>
  );
}
