import { BASE_CURRENCY } from '../lib/format';
import { useViewer } from '../lib/viewer';

/** Rupees (the real price) first, then common currencies for approximate prices. */
const COMMON = [BASE_CURRENCY, 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'];

/** Chooses the currency for approximate prices. Detected from the visitor's IP by default. */
export function CurrencyPicker() {
  const { currency, detectedCurrency, rates, setCurrency } = useViewer();
  const codes = [...new Set([...COMMON, detectedCurrency, currency])].filter(
    (code): code is string => Boolean(code) && (code === BASE_CURRENCY || code! in rates),
  );
  return (
    <select
      aria-label="Currency"
      value={codes.includes(currency) ? currency : BASE_CURRENCY}
      onChange={(e) => setCurrency(e.target.value)}
      className="rounded-full border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:text-ink focus:border-accent focus:outline-none"
    >
      {codes.map((code) => (
        <option key={code} value={code}>
          {code === BASE_CURRENCY ? `₹ ${code}` : code}
        </option>
      ))}
    </select>
  );
}
