import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useDebouncedDraft } from '../../hooks/useDebouncedValue';
import { CATEGORY_LABELS } from '../../lib/format';
import { EVENT_CATEGORIES } from '../../lib/types';
import type { EventFilters as Filters, FilterKey } from './useEventFilters';

interface Props {
  filters: Filters;
  onChange: (key: FilterKey, value: string) => void;
}

const MORE_KEYS: FilterKey[] = ['venue', 'from', 'to', 'minPrice', 'maxPrice'];

/** An input that writes to the URL after the user pauses typing. */
function FilterInput({
  name,
  label,
  value,
  onChange,
  ...props
}: { name: FilterKey; label: string; value: string; onChange: Props['onChange'] } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'name'
>) {
  const [draft, setDraft] = useDebouncedDraft(value, (next) => onChange(name, next));
  return (
    <label className="block text-sm font-medium">
      <span className="mb-1.5 block">{label}</span>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
        {...props}
      />
    </label>
  );
}

export function EventFilters({ filters, onChange }: Props) {
  const activeMore = MORE_KEYS.filter((key) => filters[key]).length;
  const [open, setOpen] = useState(activeMore > 0);
  const [query, setQuery] = useDebouncedDraft(filters.q, (next) => onChange('q', next));

  const chip = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
      active
        ? 'border-ink bg-ink text-bg'
        : 'border-line bg-surface text-muted hover:border-ink/40 hover:text-ink'
    }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            aria-label="Search events"
            placeholder="Search by name, venue or code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface py-3.5 pl-12 pr-4 text-base shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="more-filters"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-5 py-3 text-sm font-semibold shadow-sm transition hover:bg-surface-2"
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          More filters
          {activeMore > 0 && (
            <span className="grid size-5 place-items-center rounded-full bg-accent text-xs text-accent-ink">
              {activeMore}
            </span>
          )}
        </button>
      </div>

      <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={!filters.category}
          onClick={() => onChange('category', '')}
          className={chip(!filters.category)}
        >
          All
        </button>
        {EVENT_CATEGORIES.map((category) => {
          const active = filters.category === category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={active}
              onClick={() => onChange('category', active ? '' : category)}
              className={chip(active)}
            >
              {CATEGORY_LABELS[category]}
            </button>
          );
        })}
      </div>

      {open && (
        <div
          id="more-filters"
          className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <FilterInput
            name="venue"
            label="Venue"
            value={filters.venue}
            onChange={onChange}
            placeholder="Any venue"
          />
          <FilterInput
            name="from"
            label="From"
            type="date"
            value={filters.from}
            onChange={onChange}
          />
          <FilterInput
            name="to"
            label="To"
            type="date"
            value={filters.to}
            onChange={onChange}
            min={filters.from || undefined}
          />
          <FilterInput
            name="minPrice"
            label="Min price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={filters.minPrice}
            onChange={onChange}
          />
          <FilterInput
            name="maxPrice"
            label="Max price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={filters.maxPrice}
            onChange={onChange}
          />
          {activeMore > 0 && (
            <button
              type="button"
              onClick={() => MORE_KEYS.forEach((key) => onChange(key, ''))}
              className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-muted hover:text-ink sm:col-span-2 lg:col-span-5"
            >
              <X aria-hidden className="size-4" /> Reset these filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}
