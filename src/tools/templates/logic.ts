/**
 * Message templates: `{placeholder}` parsing and filling (pure).
 * Grammar: `{name}` where name is a letter followed by letters, digits, `_` or `-` (max 40).
 * `{{` and `}}` are literal braces. Anything else (`{ like this }`) is left as typed.
 */

export interface TemplateDraft {
  name: string;
  body: string;
}

export type Segment = { kind: 'text'; text: string } | { kind: 'ph'; name: string };

const TOKEN = /\{\{|\}\}|\{([A-Za-z][\w-]{0,39})\}/g;

export function tokenize(body: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  const push = (text: string) => {
    if (!text) return;
    const prev = out.at(-1);
    if (prev?.kind === 'text') prev.text += text;
    else out.push({ kind: 'text', text });
  };
  for (const m of body.matchAll(TOKEN)) {
    push(body.slice(last, m.index));
    if (m[1]) out.push({ kind: 'ph', name: m[1] });
    else push(m[0][0]!); // "{{" -> "{", "}}" -> "}"
    last = m.index + m[0].length;
  }
  push(body.slice(last));
  return out;
}

/** Unique placeholder names in order of first appearance. */
export function placeholders(body: string): string[] {
  const seen = new Set<string>();
  for (const s of tokenize(body)) if (s.kind === 'ph') seen.add(s.name);
  return [...seen];
}

/** Fill placeholders; blank or unknown ones stay visible as `{name}` so nothing is lost silently. */
export function fillTemplate(body: string, values: Record<string, string | undefined>): string {
  return tokenize(body)
    .map((s) => {
      if (s.kind === 'text') return s.text;
      const v = values[s.name];
      return v !== undefined && v.trim() !== '' ? v : `{${s.name}}`;
    })
    .join('');
}

/** Names still unfilled in the output. */
export function missing(body: string, values: Record<string, string | undefined>): string[] {
  return placeholders(body).filter((n) => !values[n]?.trim());
}

/** "tech_name" -> "Tech name"; "ETA" stays "ETA". */
export function labelFor(name: string): string {
  const words = name
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b(url|eta|id|ip|mfa)\b/gi, (w) => w.toUpperCase());
  if (!words) return name;
  return words[0]!.toUpperCase() + words.slice(1);
}

const NEVER = /pass|pwd|secret|token|code|pin|key|otp|mfa/i;
const REMEMBER = /^(?:tech_\w+|my_\w+|company|team|signature|helpdesk_\w+|support_\w+)$/i;

/** Non-sensitive placeholders about the sender whose last value is remembered on the device. */
export function isRemembered(name: string): boolean {
  return REMEMBER.test(name) && !NEVER.test(name);
}

/** Keep only remembered keys with non-empty values. */
export function rememberable(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) if (isRemembered(k) && v.trim()) out[k] = v.trim();
  return out;
}

/** A first line "Subject: …" becomes the share title / email subject. */
export function splitSubject(text: string): { subject?: string; body: string } {
  const m = /^\s*subject:[ \t]*(.*)\r?\n/i.exec(text);
  if (!m) return { body: text };
  return {
    subject: m[1]!.trim() || undefined,
    body: text.slice(m[0].length).replace(/^\s*\n/, ''),
  };
}

/** mailto: with subject and body (opens the Mail app, which does use the subject). */
export function mailtoHref(subject: string | undefined, body: string): string {
  const q = [
    subject ? `subject=${encodeURIComponent(subject)}` : '',
    `body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`,
  ].filter(Boolean);
  return `mailto:?${q.join('&')}`;
}

export function validateTemplate(d: TemplateDraft): { name?: string; body?: string } {
  const e: { name?: string; body?: string } = {};
  if (!d.name.trim()) e.name = 'Enter a name.';
  if (!d.body.trim()) e.body = 'Write the message.';
  return e;
}

/** Generic examples seeded on first run. Short, friendly, nothing client-specific. */
export const DEFAULT_TEMPLATES: TemplateDraft[] = [
  {
    name: 'Password reset notice',
    body: `Subject: Your password has been reset

Hi {first_name},

As requested, we've reset the password for {account}. You'll get the temporary password separately, by phone or in person.

Sign in at {sign_in_url} and choose a new password when asked. If you didn't ask for this reset, reply right away.

Thanks,
{tech_name}`,
  },
  {
    name: 'New user welcome',
    body: `Subject: Welcome to {organization}

Hi {first_name},

Welcome aboard! Your account is ready.

Username: {username}

You'll get your temporary password separately. When you first sign in at {sign_in_url}, you'll be asked to set a new password and set up multi-factor authentication on your phone.

Questions? Contact us at {helpdesk_contact}.

{tech_name}`,
  },
  {
    name: 'How to report a phishing email',
    body: `Subject: How to report a suspicious email

Hi {first_name},

If an email looks suspicious:

1. Don't click links, open attachments or reply.
2. In Outlook, use the Report button and choose Report phishing. If you don't see it, forward the email to {report_address}.
3. Delete it.

If you already clicked a link or entered your password, contact us right away at {helpdesk_contact}. It's never a bother to check.

Thanks,
{tech_name}`,
  },
  {
    name: 'Outage notice',
    body: `Subject: Service outage: {service}

Hello,

We're aware of an issue affecting {service} since {start_time}.

Impact: {impact}

We're working on it and will send an update by {next_update}. You don't need to do anything right now.

{tech_name}`,
  },
  {
    name: 'On my way (ETA)',
    body: `Hi {first_name}, this is {tech_name}. I'm on my way to {site} and expect to arrive around {eta}. See you soon!`,
  },
  {
    name: 'Ticket closure',
    body: `Subject: Ticket {ticket} resolved

Hi {first_name},

Good news: we've resolved ticket {ticket}.

What we did: {resolution}

If the problem comes back or anything isn't right, just reply to this email and we'll reopen it.

Thanks for your patience,
{tech_name}`,
  },
];
