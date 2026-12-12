import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/**
 * Answers every app asks for on start-up: location unknown and rupees only, as in local
 * development. Tests override them with server.use() when they are about currency or zones.
 */
export const defaultHandlers = [
  http.get('/api/locale', () =>
    HttpResponse.json({ country: null, timeZone: null, currency: null }),
  ),
  http.get('/api/rates', () =>
    HttpResponse.json({ base: 'INR', rates: { INR: 1 }, updatedAt: null }),
  ),
];

/** Shared mock API for component tests; each test adds the handlers it needs with server.use(). */
export const server = setupServer(...defaultHandlers);
