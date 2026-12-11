import type { EventCategory } from './types';

/**
 * Display formats live here so the whole app agrees. Locale and currency are fixed
 * (the API stores one currency); switching market is a one-line change.
 */
const LOCALE = 'en-US';
const CURRENCY = 'USD';

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY });
const day = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const time = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' });
const month = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const dayOfMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric' });

export const formatMoney = (amount: number) => money.format(amount);
export const formatPrice = (amount: number) => (amount === 0 ? 'Free' : money.format(amount));
export const formatDay = (iso: string) => day.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDateTime = (iso: string) => `${formatDay(iso)} · ${formatTime(iso)}`;
export const monthShort = (iso: string) => month.format(new Date(iso)).toUpperCase();
export const dayNumber = (iso: string) => dayOfMonth.format(new Date(iso));

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  CONCERT: 'Concert',
  CONFERENCE: 'Conference',
  SPORTS: 'Sports',
  THEATRE: 'Theatre',
  OTHER: 'Other',
};

/** Tailwind classes per category (full class names so Tailwind can see them). */
export const CATEGORY_STYLES: Record<EventCategory, { bg: string; text: string }> = {
  CONCERT: { bg: 'bg-concert', text: 'text-concert' },
  CONFERENCE: { bg: 'bg-conference', text: 'text-conference' },
  SPORTS: { bg: 'bg-sports', text: 'text-sports' },
  THEATRE: { bg: 'bg-theatre', text: 'text-theatre' },
  OTHER: { bg: 'bg-other', text: 'text-other' },
};

export const pluralize = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
