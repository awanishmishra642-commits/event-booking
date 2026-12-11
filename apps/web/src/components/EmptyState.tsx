import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-line px-6 py-16 text-center">
      <div
        aria-hidden
        className="mb-4 grid size-14 place-items-center rounded-2xl bg-surface-2 text-muted"
      >
        {icon}
      </div>
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <div className="mt-2 max-w-md text-muted">{children}</div>}
    </div>
  );
}
