import { Link } from 'react-router';

export function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight"
      aria-label="Stubly home"
    >
      <svg aria-hidden viewBox="0 0 32 32" className="size-7">
        <rect x="2" y="7" width="28" height="18" rx="4" className="fill-accent" />
        <circle cx="2" cy="16" r="3.5" className="fill-bg" />
        <circle cx="30" cy="16" r="3.5" className="fill-bg" />
        <path d="M20 9v14" className="stroke-bg" strokeWidth="1.6" strokeDasharray="2 2" />
      </svg>
      Stubly
    </Link>
  );
}
