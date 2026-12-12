import { BASE_CURRENCY, formatApprox } from '../lib/format';
import { useViewer } from '../lib/viewer';

/**
 * "≈ £39.90": a rupee amount converted to the viewer's currency, or nothing when the
 * viewer uses rupees, the amount is zero, or no rate is known.
 */
export function ApproxPrice({ amount, className = '' }: { amount: number; className?: string }) {
  const { currency, rates } = useViewer();
  const rate = rates[currency];
  if (currency === BASE_CURRENCY || amount === 0 || !rate) return null;
  return (
    <span className={`text-sm text-muted ${className}`} title="Approximate; you pay in rupees">
      {formatApprox(amount * rate, currency)}
    </span>
  );
}
