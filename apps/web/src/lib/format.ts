import { zoneLabel } from './timezone';
import type { EventCategory } from './types';

/**
 * Display formats live here so the whole app agrees. Locale and currency are fixed
 * (the API stores one currency); switching market is a one-line change.
 */
const LOCALE = 'en-US';
/** Prices are stored in rupees: the real price. Other currencies are approximations. */
export const BASE_CURRENCY = 'INR';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: BASE_CURRENCY });

/** An approximate amount in another currency: "≈ £39.90". */
export function formatApprox(amount: number, currency: string): string {
  return `≈ ${new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(amount)}`;
}

/**
 * Date parts in a given IANA zone (the venue's, for events); without one, the browser's.
 * A formatter per zone is cached, since Intl formatters are relatively costly to build.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();
function fmt(options: Intl.DateTimeFormatOptions, timeZone?: string) {
  const key = JSON.stringify([options, timeZone]);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone });
    formatters.set(key, formatter);
  }
  return formatter;
}

export const formatMoney = (amount: number) => money.format(amount);
export const formatPrice = (amount: number) => (amount === 0 ? 'Free' : money.format(amount));
export const formatDay = (iso: string, timeZone?: string) =>
  fmt({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }, timeZone).format(
    new Date(iso),
  );
export const formatTime = (iso: string, timeZone?: string) =>
  fmt({ hour: 'numeric', minute: '2-digit' }, timeZone).format(new Date(iso));
/** "7:30 PM IST": the time in a zone, labelled with that zone. */
export const formatZonedTime = (iso: string, timeZone: string) =>
  `${formatTime(iso, timeZone)} ${zoneLabel(new Date(iso), timeZone)}`;
/** "Fri, Mar 15, 2030 · 7:30 PM IST" (zone label only when a zone is given). */
export const formatDateTime = (iso: string, timeZone?: string) =>
  `${formatDay(iso, timeZone)} · ${timeZone ? formatZonedTime(iso, timeZone) : formatTime(iso)}`;
export const monthShort = (iso: string, timeZone?: string) =>
  fmt({ month: 'short' }, timeZone).format(new Date(iso)).toUpperCase();
export const dayNumber = (iso: string, timeZone?: string) =>
  fmt({ day: 'numeric' }, timeZone).format(new Date(iso));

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
