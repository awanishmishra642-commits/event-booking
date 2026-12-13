import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './helpers/test-app.js';

describe('HTTP app', () => {
  const { app } = buildTestApp();

  describe('GET /health', () => {
    it('responds 200 with status ok', async () => {
      const res = await request(app).get('/health');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ status: 'ok' });
    });

    it('responds 503 when the database does not answer, so the platform can react', async () => {
      const { app: down } = buildTestApp({
        healthCheck: async () => {
          throw new Error('connection refused');
        },
      });

      const res = await request(down).get('/health');

      expect(res.status).toBe(503);
      expect(res.body).toEqual({ status: 'unavailable', database: 'down' });
    });
  });

  describe('unknown routes', () => {
    it('responds 404 with the standard error shape', async () => {
      const res = await request(app).get('/api/does-not-exist');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
        requestId: expect.any(String),
      });
    });
  });

  describe('malformed JSON body', () => {
    it('responds 400 VALIDATION_ERROR instead of crashing', async () => {
      const res = await request(app)
        .post('/api/anything')
        .set('Content-Type', 'application/json')
        .send('{"tickets": ');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBe('Request body is not valid JSON');
    });
  });

  describe('request id', () => {
    it('generates an x-request-id when the client sends none', async () => {
      const res = await request(app).get('/health');

      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('echoes the client x-request-id so logs can be correlated', async () => {
      const res = await request(app).get('/health').set('x-request-id', 'trace-abc-123');

      expect(res.headers['x-request-id']).toBe('trace-abc-123');
    });

    it('uses the same id in error bodies as in the header', async () => {
      const res = await request(app).get('/nope').set('x-request-id', 'trace-xyz');

      expect(res.body.requestId).toBe('trace-xyz');
    });
  });

  describe('security headers', () => {
    it('hides the framework and sets helmet defaults', async () => {
      const res = await request(app).get('/health');

      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });
});
