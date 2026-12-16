import 'server-only';
import crypto from 'node:crypto';

// Signed links (add a card, accept a quote) that work without logging in. The signature covers the purpose and the id,
// so a quote link can't be used as a card link. Set APP_SECRET in production.
const secret = () => process.env.APP_SECRET || process.env.CRON_SECRET || 'dev-secret-change-me';

export const sign = (purpose: string, id: string) => crypto.createHmac('sha256', secret()).update(`${purpose}:${id}`).digest('base64url').slice(0, 32);
export const verify = (purpose: string, id: string, sig: string) => {
  const a = Buffer.from(sign(purpose, id)), b = Buffer.from(sig || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
export const cardLink = (key: string, ref: string) => `${appUrl()}/card/${key}/${ref}?t=${sign('card', ref)}`;
export const quoteLink = (key: string, ref: string) => `${appUrl()}/q/${key}/${ref}?t=${sign('quote', ref)}`;
export const calendarLink = (kind: 'pro' | 'company', id: number) => `${appUrl()}/ics/${kind}/${id}?t=${sign(`ics-${kind}`, String(id))}`;
export const invoiceLink = (key: string, number: string, token: string) => `${appUrl()}/invoice/${key}/${number}?t=${token}`;
export const rateLink = (key: string, ref: string, stars?: number) => `${appUrl()}/r/${key}/${ref}?t=${sign('rate', ref)}${stars ? `&s=${stars}` : ''}`;
export const googleOAuthState = (userId: number, area: string) => `${userId}.${area}.${sign('gcal', `${userId}.${area}`)}`;
