import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { buildTestApp } from './helpers/test-app.js';

/** A stand-in for apps/web/dist: an index page and one hashed asset. */
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'web-dist-'));
fs.mkdirSync(path.join(dist, 'assets'));
fs.writeFileSync(
  path.join(dist, 'index.html'),
  '<!doctype html><title>Stubly</title><div id="root"></div>',
);
fs.writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'console.log("app")');
afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

describe('serving the web app (single-service deploy)', () => {
  const { app } = buildTestApp({ webDistDir: dist });

  it('serves the SPA at /', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<div id="root">');
    // The page must not be cached, or users would keep requesting old asset names.
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves index.html for client-side routes, so deep links and reloads work', async () => {
    for (const route of ['/bookings', '/admin', '/login?next=1']) {
      const res = await request(app).get(route);

      expect(res.status, route).toBe(200);
      expect(res.text, route).toContain('<div id="root">');
    }
  });

  it('serves hashed assets with a long, immutable cache', async () => {
    const res = await request(app).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.text).toBe('console.log("app")');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('keeps 404s for unknown API routes and missing assets', async () => {
    const api = await request(app).get('/api/does-not-exist');
    expect(api.status).toBe(404);
    expect(api.body.error.code).toBe('NOT_FOUND');

    const asset = await request(app).get('/assets/missing.js');
    expect(asset.status).toBe(404);
  });

  it('still answers the health check', async () => {
    expect((await request(app).get('/health')).body).toEqual({ status: 'ok' });
  });

  it('does not serve the SPA for non-GET requests', async () => {
    expect((await request(app).post('/bookings')).status).toBe(404);
  });
});

describe('without a web build configured', () => {
  it('responds 404 at / (API-only, as in development)', async () => {
    const { app } = buildTestApp();

    expect((await request(app).get('/')).status).toBe(404);
  });
});
