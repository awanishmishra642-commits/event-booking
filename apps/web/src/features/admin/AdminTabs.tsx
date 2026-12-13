import { NavLink } from 'react-router';

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
    isActive ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
  }`;

/** Switches between the admin screens. */
export function AdminTabs() {
  return (
    <nav aria-label="Admin" className="flex gap-1">
      <NavLink to="/admin" end className={tabClass}>
        Events
      </NavLink>
      <NavLink to="/admin/staff" className={tabClass}>
        Support staff
      </NavLink>
    </nav>
  );
}
