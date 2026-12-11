import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppError } from '../src/shared/errors/app-error.js';
import { errorHandler } from '../src/shared/middleware/error-handler.js';

/** Builds a throwaway app whose only route runs `handler`, followed by the error handler. */
function appThatRuns(handler: RequestHandler) {
  const app = express();
  app.get('/boom', handler);
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps an AppError to its status, code, message and details', async () => {
    const app = appThatRuns(() => {
      throw new AppError('INSUFFICIENT_SEATS', 409, 'Only 3 seats left', { available: 3 });
    });

    const res = await request(app).get('/boom');

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seats left',
      details: { available: 3 },
    });
  });

  it('handles errors from async handlers (Express 5 promise rejection)', async () => {
    const app = appThatRuns(async () => {
      throw new AppError('FORBIDDEN', 403, 'Admins only');
    });

    const res = await request(app).get('/boom');

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: 'FORBIDDEN', message: 'Admins only' });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const app = appThatRuns(() => {
      throw new Error('database password is hunter2');
    });

    const res = await request(app).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
    });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });
});

describe('AppError', () => {
  it('is a real Error with a name, so stack traces and instanceof work', () => {
    const err = new AppError('NOT_FOUND', 404, 'Event not found');

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
    expect(err.name).toBe('AppError');
    expect(err.status).toBe(404);
  });
});
