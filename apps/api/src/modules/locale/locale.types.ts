/** Where a visitor appears to be. Any field may be unknown. */
export interface ViewerLocale {
  country: string | null;
  timeZone: string | null;
  currency: string | null;
}

/** Finds a public IP's location. Returns null when the service cannot place it. */
export interface GeoLookup {
  lookup(ip: string): Promise<ViewerLocale | null>;
}

/** Exchange rates: 1 unit of `base` = rates[code] units of `code`. */
export interface RateTable {
  base: string;
  rates: Record<string, number>;
  /** When the rates were last published; null if none could be loaded. */
  updatedAt: string | null;
}

export interface RatesProvider {
  latest(base: string): Promise<RateTable>;
}
