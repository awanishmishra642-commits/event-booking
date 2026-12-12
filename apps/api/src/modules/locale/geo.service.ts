import { isIP } from 'node:net';
import type { Clock } from '../../shared/clock.js';
import { logger } from '../../shared/logger.js';
import type { GeoLookup, ViewerLocale } from './locale.types.js';

const UNKNOWN: ViewerLocale = { country: null, timeZone: null, currency: null };
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 10_000;

/** Node reports IPv4 clients as "::ffff:1.2.3.4" on dual-stack sockets. */
function normalise(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

/** Loopback, private and link-local ranges: they say nothing about where a visitor is. */
function isPublic(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) {
    const [a = 0, b = 0] = ip.split('.').map(Number);
    return !(
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
    );
  }
  if (kind === 6) {
    const lower = ip.toLowerCase();
    return !(
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    );
  }
  return false;
}

/**
 * Works out a visitor's location from their IP. Private addresses are never sent to the
 * lookup service, answers are cached for a day, and any failure means "unknown": the app
 * then uses the browser's own settings.
 */
export class GeoService {
  private readonly cache = new Map<string, { value: ViewerLocale; expiresAt: number }>();

  constructor(
    private readonly lookup: GeoLookup,
    private readonly clock: Clock,
  ) {}

  async locate(rawIp: string): Promise<ViewerLocale> {
    const ip = normalise(rawIp);
    if (!isPublic(ip)) return UNKNOWN;

    const now = this.clock.now().getTime();
    const cached = this.cache.get(ip);
    if (cached && cached.expiresAt > now) return cached.value;

    let value: ViewerLocale;
    try {
      value = (await this.lookup.lookup(ip)) ?? UNKNOWN;
    } catch (err) {
      logger.warn({ err }, 'IP geolocation failed; using the browser settings instead');
      return UNKNOWN; // not cached, so the next visit tries again
    }
    if (this.cache.size >= MAX_ENTRIES) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(ip, { value, expiresAt: now + DAY_MS });
    return value;
  }
}
