import type { Clock } from '../../shared/clock.js';
import { logger } from '../../shared/logger.js';
import type { RateTable, RatesProvider } from './locale.types.js';

/** Event prices are stored in rupees; other currencies are shown as approximations. */
export const BASE_CURRENCY = 'INR';
const TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 15 * 60 * 1000;
const INR_ONLY: RateTable = { base: BASE_CURRENCY, rates: { [BASE_CURRENCY]: 1 }, updatedAt: null };

/**
 * Exchange rates from INR, fetched at most every 6 hours. If a refresh fails the last
 * good rates are kept; if none ever loaded, only INR is offered.
 */
export class RatesService {
  private cached: RateTable | null = null;
  /** When to ask the provider next: TTL after a success, a short pause after a failure. */
  private refreshAt = 0;

  constructor(
    private readonly provider: RatesProvider,
    private readonly clock: Clock,
  ) {}

  async current(): Promise<RateTable> {
    const now = this.clock.now().getTime();
    if (now < this.refreshAt) return this.cached ?? INR_ONLY;
    try {
      this.cached = await this.provider.latest(BASE_CURRENCY);
      this.refreshAt = now + TTL_MS;
    } catch (err) {
      logger.warn({ err }, 'Exchange rates refresh failed');
      this.refreshAt = now + RETRY_MS; // don't call a failing service on every request
    }
    return this.cached ?? INR_ONLY;
  }
}
