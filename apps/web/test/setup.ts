import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './msw-server';

// Pages load on demand (React.lazy). The first import of a page in a busy test run can take
// more than the default 1s, so give findBy* and waitFor more room.
configure({ asyncUtilTimeout: 5000 });

// Fail loudly if a component calls an endpoint the test did not mock.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
afterAll(() => server.close());
