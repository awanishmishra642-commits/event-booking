import { createContext, useContext, type ReactNode } from 'react';
import { browserTimeZone } from './timezone';

/** Where the viewer is: their time zone (and, later, their currency). */
export interface Viewer {
  timeZone: string;
}

const ViewerContext = createContext<Viewer | null>(null);

/** Provides the viewer's location to the app. Without a provider, the browser's settings apply. */
export function ViewerProvider({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export function useViewer(): Viewer {
  return useContext(ViewerContext) ?? { timeZone: browserTimeZone() };
}
