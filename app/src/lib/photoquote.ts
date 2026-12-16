import 'server-only';
import { featureOn } from './platform';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Company, PhotoEstimate } from '@/db/schema';
import type { Selection } from '@engine/types.ts';
import { quote as priceQuote } from '@engine/pricing.ts';
import { withDefaults } from './settings';
import { randomToken } from './auth';
import { createLead } from './leads';
import { notifyAdmins } from './notify';
import { moneyFor, selectionSummary } from './format';

// Photo quotes: the customer snaps a few rooms, an AI vision model reads the home (rooms, size, condition, extras)
// against this company's own price list, and the booking form fills itself in. With no AI key, the photos go to the
// office as a lead and the customer gets a quote by email or text.

export const aiAvailable = () => !!process.env.ANTHROPIC_API_KEY;
const MAX_BYTES = 1_500_000;

export async function photoQuoteMode(company: Company): Promise<'ai' | 'office' | 'off'> {
  const s = withDefaults(company.settings).photoQuotes;
  if (!s.enabled) return 'off';
  // Instant AI pricing is a paid-plan feature; on other plans photos still come to the office as a lead.
  return s.useAi && aiAvailable() && (await featureOn(company, 'ai')) ? 'ai' : 'office';
}

function parsePhotos(list: unknown, max: number) {
  if (!Array.isArray(list)) throw Object.assign(new Error('Add at least one photo.'), { code: 'no_photos' });
  const out: { mime: string; data: string }[] = [];
  for (const p of list.slice(0, max)) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(p));
    if (!m) continue;
    if ((m[2].length * 3) / 4 > MAX_BYTES) throw Object.assign(new Error('One of the photos is too big. Please try again.'), { code: 'too_big' });
    out.push({ mime: m[1], data: m[2] });
  }
  if (!out.length) throw Object.assign(new Error('Those photos could not be read. Please use JPG or PNG.'), { code: 'no_photos' });
  return out;
}

function promptFor(company: Company, serviceId?: string) {
  const c = company.config;
  return `You are estimating a home cleaning job from customer photos for "${c.company.name}".
Look at every photo and estimate the home. Only use these exact ids:
- serviceId: ${c.services.map((s) => `"${s.id}" (${s.name}${s.description ? `: ${s.description}` : ''})`).join(', ')}${serviceId ? `. The customer picked "${serviceId}"; keep it unless the photos clearly need a deeper clean (heavy build-up, move-out).` : ''}
- bedrooms: whole number ${c.home.bedrooms.min}-${c.home.bedrooms.max}${c.home.bedrooms.zeroLabel ? ` (0 = ${c.home.bedrooms.zeroLabel})` : ''}
- bathrooms: ${c.home.bathrooms.min}-${c.home.bathrooms.max} in steps of ${c.home.bathrooms.step ?? 1}
- sqftBandId: ${c.home.sqftBands.map((b) => `"${b.id}" (${b.label})`).join(', ')}
- homeTypeId: ${c.home.homeTypes.map((h) => `"${h.id}" (${h.label})`).join(', ')}
- extras (only if clearly needed, like an oven with baked-on grease, a dirty fridge interior, interior windows): ${c.extras.map((e) => `"${e.id}" (${e.label}${e.maxQty ? `, qty up to ${e.maxQty}` : ''})`).join(', ') || 'none'}
- modifiers (only if you see them): ${c.modifiers.map((m) => `"${m.id}" (${m.label})`).join(', ') || 'none'}
Photos rarely show every room: count rooms you can see, and if the home looks bigger than what is shown, say so in notes instead of guessing high.
Reply with JSON only, no other text:
{"serviceId":"...","bedrooms":2,"bathrooms":1,"sqftBandId":"...","homeTypeId":"...","extras":[{"id":"...","qty":1}],"modifiers":[],"condition":"light|average|heavy","notes":"one or two short sentences for the customer about what you saw","confidence":"low|medium|high"}`;
}

/** Keep only what fits the company's real options, so the estimate always prices. */
export function toSelection(company: Company, e: PhotoEstimate, base: Partial<Selection>): Selection {
  const c = company.config, h = c.home;
  const svc = c.services.find((s) => s.id === e.serviceId) ?? c.services.find((s) => s.id === base.serviceId) ?? c.services[0];
  const step = h.bathrooms.step ?? 1;
  const clamp = (n: unknown, lo: number, hi: number, d: number) => { const v = Number(n); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const freq = base.frequencyId && svc.frequencies.includes(base.frequencyId) ? base.frequencyId : svc.frequencies[0];
  return {
    postalCode: base.postalCode ?? '', serviceId: svc.id,
    bedrooms: Math.round(clamp(e.bedrooms, h.bedrooms.min, h.bedrooms.max, base.bedrooms ?? h.bedrooms.min)),
    bathrooms: Math.round(clamp(e.bathrooms, h.bathrooms.min, h.bathrooms.max, base.bathrooms ?? h.bathrooms.min) / step) * step,
    sqftBandId: h.sqftBands.some((b) => b.id === e.sqftBandId) ? e.sqftBandId! : base.sqftBandId ?? h.sqftBands[0].id,
    homeTypeId: h.homeTypes.some((t) => t.id === e.homeTypeId) ? e.homeTypeId! : base.homeTypeId ?? h.homeTypes[0].id,
    frequencyId: freq,
    extras: (e.extras ?? []).filter((x) => c.extras.some((ce) => ce.id === x.id)).map((x) => { const ce = c.extras.find((y) => y.id === x.id)!; return { id: x.id, qty: Math.max(1, Math.min(ce.maxQty ?? 1, Math.round(Number(x.qty) || 1))) }; }),
    modifiers: (e.modifiers ?? []).filter((m) => c.modifiers.some((cm) => cm.id === m)),
  };
}

async function askAi(company: Company, photos: { mime: string; data: string }[], serviceId?: string): Promise<PhotoEstimate> {
  const res = await fetch(`${(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '')}/v1/messages`, {
    method: 'POST', signal: AbortSignal.timeout(45000),
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.AI_MODEL || 'claude-sonnet-5-5', max_tokens: 600,
      messages: [{ role: 'user', content: [...photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data } })), { type: 'text', text: promptFor(company, serviceId) }] }],
    }),
  });
  const j = await res.json().catch(() => ({})) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(j.error?.message || `AI service said ${res.status}`);
  const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('The estimate could not be read.');
  return JSON.parse(m[0]) as PhotoEstimate;
}

export interface PhotoQuoteInput { photos: unknown; selection?: Partial<Selection>; firstName?: string; email?: string; phone?: string; note?: string }

export async function createPhotoQuote(company: Company, input: PhotoQuoteInput) {
  const mode = await photoQuoteMode(company);
  if (mode === 'off') throw Object.assign(new Error('Photo quotes are switched off.'), { code: 'off' });
  const photos = parsePhotos(input.photos, withDefaults(company.settings).photoQuotes.maxPhotos);
  const db = await getDb();
  const fmt = moneyFor(company.config);
  let estimate: PhotoEstimate | null = null, selection: Selection | null = null, quoteCents: number | null = null, error: string | null = null, recurringCents: number | null = null;
  if (mode === 'ai') {
    try {
      estimate = await askAi(company, photos, input.selection?.serviceId);
      selection = toSelection(company, estimate, input.selection ?? {});
      const q = priceQuote(company.config, selection.postalCode ? selection : { ...selection, postalCode: company.config.serviceAreas[0]?.prefix ?? '' });
      quoteCents = q.totalCents; recurringCents = q.recurring?.totalCents ?? null;
    } catch (e) { error = (e as Error).message; }
  }
  const token = randomToken(18);
  const [row] = await db.insert(schema.photoQuotes).values({ companyId: company.id, token, photos, estimate, quoteCents, mode: estimate ? 'ai' : 'office', error }).returning();

  // Office copy: a lead with the photos, whether or not AI priced it.
  const email = (input.email ?? '').trim().toLowerCase(), phone = (input.phone ?? '').trim();
  if (email || phone || !estimate) {
    const summary = selection ? `${selectionSummary(company.config, selection).service}, ${selectionSummary(company.config, selection).rooms}` : 'Needs a quote from the office';
    const lead = await createLead(company, {
      kind: 'photo_quote', firstName: input.firstName ?? '', email, phone,
      data: { photoQuoteId: row.id, photos: photos.length, estimate, quoteCents, message: input.note ?? '', summary }, note: estimate ? `AI estimate: ${summary}, ${fmt(quoteCents ?? 0)}. ${estimate.notes ?? ''}` : `Photos received${error ? ` (AI error: ${error})` : ''}. ${input.note ?? ''}`,
    }, null);
    await db.update(schema.photoQuotes).set({ leadId: lead.id }).where(eq(schema.photoQuotes.id, row.id));
    await notifyAdmins(company, 'admin_photo_quote', {
      company_name: company.config.company.name, lead_name: input.firstName || email || phone || 'A visitor', lead_email: email, lead_phone: phone, photo_count: String(photos.length),
      estimate: estimate ? `AI estimate: ${summary}, ${fmt(quoteCents ?? 0)}.\n${estimate.notes ?? ''}` : 'No AI estimate: please send them a quote.', lead_link: `${(process.env.APP_URL || '').replace(/\/$/, '')}/admin/leads/${lead.id}`,
    });
  }
  return { token, mode: estimate ? 'ai' as const : 'office' as const, selection, quoteCents, recurringCents, notes: estimate?.notes ?? '', confidence: estimate?.confidence ?? null, condition: estimate?.condition ?? null };
}

/** Attach a photo quote's pictures to the booking it turned into, so the cleaner sees them. */
export async function attachPhotoQuote(company: Company, token: string | undefined, bookingId: number) {
  if (!token) return;
  const db = await getDb();
  const [pq] = await db.select().from(schema.photoQuotes).where(eq(schema.photoQuotes.token, token));
  if (!pq || pq.companyId !== company.id || pq.bookingId) return;
  await db.update(schema.photoQuotes).set({ bookingId }).where(eq(schema.photoQuotes.id, pq.id));
  for (const p of pq.photos) await db.insert(schema.jobMedia).values({ companyId: company.id, bookingId, file: 'db', data: p.data, mime: p.mime, kind: 'before', caption: 'Customer photo (quote)' });
}
