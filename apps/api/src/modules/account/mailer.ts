import type { Logger } from 'pino';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** Sends email. Swapped for a recording fake in tests. */
export interface Mailer {
  send(email: Email): Promise<void>;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Sends through Resend's HTTP API (https://resend.com/docs/api-reference/emails). */
export class ResendMailer implements Mailer {
  private readonly fetch: Fetch;

  constructor(private readonly options: { apiKey: string; from: string; fetch?: Fetch }) {
    this.fetch = options.fetch ?? ((url, init) => fetch(url, init));
  }

  async send({ to, subject, text }: Email): Promise<void> {
    const response = await this.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.options.from, to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Resend refused the email: HTTP ${response.status}`);
  }
}

/**
 * Used when no email provider is configured. Logs that an email would have gone out; the
 * body (with its links) only outside production, so developers can follow them locally.
 */
export class LogMailer implements Mailer {
  constructor(
    private readonly log: Logger,
    private readonly showBody: boolean,
  ) {}

  async send({ to, subject, text }: Email): Promise<void> {
    if (this.showBody) this.log.info({ to, subject, text }, 'Email (not sent: no provider)');
    else this.log.warn({ subject }, 'Email not sent: set RESEND_API_KEY to send email');
  }
}
