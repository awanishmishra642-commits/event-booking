import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { BASE_CURRENCY } from './format';
import { browserTimeZone } from './timezone';

/** Where the viewer is, and how they want prices shown. */
export interface Viewer {
  timeZone: string;
  /** Currency for approximate prices; BASE_CURRENCY means rupees only. */
  currency: string;
  /** Detected from the visitor's IP; null if unknown. */
  detectedCurrency: string | null;
  /** 1 rupee = rates[code] units of `code`. */
  rates: Record<string, number>;
  setCurrency(currency: string): void;
}

interface LocaleResponse {
  country: string | null;
  timeZone: string | null;
  currency: string | null;
}
interface RatesResponse {
  base: string;
  rates: Record<string, number>;
  updatedAt: string | null;
}

const CURRENCY_KEY = 'stubly.currency';
const HOUR = 60 * 60 * 1000;

const ViewerContext = createContext<Viewer | null>(null);

/**
 * Locates the visitor by IP (via the API) for their time zone and currency, and loads
 * exchange rates. Until those answer, or if they fail, the browser's zone and rupees apply.
 */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const locale = useQuery({
    queryKey: ['viewer', 'locale'],
    queryFn: () => api.get<LocaleResponse>('/api/locale'),
    staleTime: HOUR,
    retry: false,
  });
  const rates = useQuery({
    queryKey: ['viewer', 'rates'],
    queryFn: () => api.get<RatesResponse>('/api/rates'),
    staleTime: HOUR,
    retry: false,
  });
  const [chosen, setChosen] = useState(() => localStorage.getItem(CURRENCY_KEY));

  const setCurrency = useCallback((currency: string) => {
    localStorage.setItem(CURRENCY_KEY, currency);
    setChosen(currency);
  }, []);

  const value = useMemo<Viewer>(() => {
    const detectedCurrency = locale.data?.currency ?? null;
    return {
      timeZone: locale.data?.timeZone ?? browserTimeZone(),
      currency: chosen ?? detectedCurrency ?? BASE_CURRENCY,
      detectedCurrency,
      rates: rates.data?.rates ?? { [BASE_CURRENCY]: 1 },
      setCurrency,
    };
  }, [locale.data, rates.data, chosen, setCurrency]);

  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

const FALLBACK: Viewer = {
  timeZone: browserTimeZone(),
  currency: BASE_CURRENCY,
  detectedCurrency: null,
  rates: { [BASE_CURRENCY]: 1 },
  setCurrency: () => undefined,
};

export function useViewer(): Viewer {
  return useContext(ViewerContext) ?? FALLBACK;
}
