import { describe, expect, it } from 'vitest';
import { ResendMailer } from '../../src/modules/account/mailer.js';

describe('ResendMailer', () => {
  it('sends through the Resend API with the key and sender', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const mailer = new ResendMailer({
      apiKey: 're_test_key',
      from: 'Stubly <tickets@example.com>',
      fetch: async (url, init) => {
        calls.push({ url: String(url), init: init! });
        return new Response('{"id":"1"}', { status: 200 });
      },
    });

    await mailer.send({ to: 'alice@example.com', subject: 'Hi', text: 'Hello' });

    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    expect(calls[0]!.init.method).toBe('POST');
    expect(new Headers(calls[0]!.init.headers).get('authorization')).toBe('Bearer re_test_key');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      from: 'Stubly <tickets@example.com>',
      to: ['alice@example.com'],
      subject: 'Hi',
      text: 'Hello',
    });
  });

  it('fails loudly when Resend refuses, without echoing the key', async () => {
    const mailer = new ResendMailer({
      apiKey: 're_secret',
      from: 'x@example.com',
      fetch: async () => new Response('{"message":"invalid"}', { status: 422 }),
    });

    const error = await mailer
      .send({ to: 'a@example.com', subject: 's', text: 't' })
      .catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/422/);
    expect((error as Error).message).not.toContain('re_secret');
  });
});
