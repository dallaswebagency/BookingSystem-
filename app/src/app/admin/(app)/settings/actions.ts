'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/log';
import { DEFAULT_SETTINGS, withDefaults, type CompanySettings } from '@/lib/settings';
import { TEMPLATES, sampleEmails, sendBrandedEmail } from '@/lib/notify';
import type { CompanyConfig, Extra, Frequency, Modifier, Option, Service, ServiceArea, Window } from '@engine/types.ts';
import { normalizeCode } from '@/lib/discounts';
import { companyPlan, featureOn } from '@/lib/platform';

/** Owner asks the platform team to switch on online card payments. Lands in Super admin support and as an email. */
export async function requestOnlinePaymentsAction() {
  const { company, user } = await requireAdmin();
  if (user.role !== 'owner') redirect('/admin/settings/payments?error=' + encodeURIComponent('Only the owner can ask for online payments.'));
  if (company.onlinePayments) redirect('/admin/settings/payments');
  const { createTicket } = await import('@/lib/support');
  await createTicket(company, user, 'Please turn on online payments',
    `${company.name} would like to take card payments online (save the card at booking, charge after the clean).\n\nTurn it on in Super admin > Companies > ${company.name} > Online payments.`);
  await logActivity(company.id, user, 'Asked for online payments to be turned on', 'company', company.id);
  redirect('/admin/settings/payments?requested=1');
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
const num = (v: unknown, d = 0) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? d : Number(v));
const parse = <T,>(fd: FormData, k: string): T[] => { try { return JSON.parse(String(fd.get(k) ?? '[]')); } catch { return []; } };
const ids = <T extends { id?: string }>(rows: T[], label: (r: T) => string) => {
  const seen = new Set<string>();
  return rows.map((r) => {
    let id = r.id && String(r.id).trim() ? slug(String(r.id)) : slug(label(r)) || 'item';
    while (seen.has(id)) id += '-2';
    seen.add(id);
    return { ...r, id };
  });
};

/**
 * Flat settings: every key of a section that the form sent. Checkboxes send a hidden "_b" marker so an unticked box
 * still counts; lists of words come in as one per line.
 */
function readFlat<S extends keyof CompanySettings>(fd: FormData, section: S, current: CompanySettings[S]) {
  const out = { ...(current as Record<string, unknown>) };
  const defaults = DEFAULT_SETTINGS[section] as Record<string, unknown>;
  for (const [k, def] of Object.entries(defaults)) {
    const field = `${section}.${k}`;
    if (typeof def === 'boolean') { if (fd.has(`_b.${field}`)) out[k] = fd.get(field) === 'on'; continue; }
    if (!fd.has(field)) continue;
    const v = String(fd.get(field));
    if (typeof def === 'number') out[k] = num(v, def);
    else if (Array.isArray(def)) out[k] = v.split('\n').map((x) => x.trim()).filter(Boolean);
    else out[k] = v.trim();
  }
  return out as CompanySettings[S];
}

export async function saveSettingsAction(fd: FormData) {
  const { company, user } = await requireAdmin();
  const section = String(fd.get('section'));
  const back = `/admin/settings/${section}`;
  const settings = withDefaults(company.settings);
  const config: CompanyConfig = structuredClone(company.config);
  let allowedOrigins = company.allowedOrigins;
  let error = '';

  switch (section) {
    case 'general': {
      settings.general = readFlat(fd, 'general', settings.general);
      const g = (k: string) => String(fd.get(k) ?? '').trim();
      config.company = { ...config.company, name: g('name') || config.company.name, phone: g('phone'), email: g('email'), timezone: g('timezone') || config.company.timezone,
        currency: (g('currency') || config.company.currency).toUpperCase(), locale: g('locale') || config.company.locale, brandColor: g('brandColor') || undefined, logo: g('logo') || undefined };
      // An uploaded logo arrives as a small PNG made in the browser. It's stored here and served from /brand/<key>/company-logo,
      // with a full address so it also loads in the booking form on the company's own website and in emails.
      const logoData = g('logoData');
      const dbl = await getDb();
      if (g('logoRemove') === '1') {
        await dbl.delete(schema.appKeys).where(eq(schema.appKeys.key, `company-logo:${company.key}`));
        config.company.logo = undefined;
      } else if (logoData.startsWith('data:image/')) {
        const m = logoData.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
        if (!m || m[2].length > 700_000) { error = 'That logo is too big. Use an image under 500 KB.'; break; }
        const value = { mime: m[1], data: m[2] };
        await dbl.insert(schema.appKeys).values({ key: `company-logo:${company.key}`, value }).onConflictDoUpdate({ target: schema.appKeys.key, set: { value } });
        const h = await headers();
        const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000';
        const base = (process.env.APP_URL || `${h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')}://${host}`).replace(/\/$/, '');
        config.company.logo = `${base}/brand/${company.key}/company-logo?v=${Date.now().toString(36)}`;
      }
      try { new Intl.NumberFormat(config.company.locale, { style: 'currency', currency: config.company.currency }); Intl.DateTimeFormat('en', { timeZone: config.company.timezone }); }
      catch { error = 'Check the currency code, language and time zone.'; }
      break;
    }
    case 'scheduling': {
      settings.scheduling = readFlat(fd, 'scheduling', settings.scheduling);
      const windows = ids(parse<Window>(fd, 'windows'), (w) => `w${String(w.start).replace(':', '')}`).filter((w) => /^\d\d:\d\d$/.test(w.start) && /^\d\d:\d\d$/.test(w.end));
      if (!windows.length) { error = 'Add at least one arrival time.'; break; }
      windows.sort((a, b) => a.start.localeCompare(b.start));
      config.schedule = {
        ...config.schedule, windows, workingDays: fd.getAll('workingDays').map(Number), crews: Math.max(1, num(fd.get('crews'), 1)),
        leadHours: Math.max(0, num(fd.get('leadHours'), 24)), maxDaysAhead: Math.max(1, num(fd.get('maxDaysAhead'), 60)),
        blockedDates: String(fd.get('blockedDates') ?? '').split(/[\s,]+/).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(),
      };
      break;
    }
    case 'services': {
      const rows = ids(parse<Service & { mBase: number; mBed: number; mBath: number }>(fd, 'services'), (s) => s.name);
      if (!rows.length) { error = 'Keep at least one service.'; break; }
      config.services = rows.filter((s) => s.name?.trim()).map((s) => ({
        id: s.id, name: s.name.trim(), description: s.description?.trim() || undefined, base: num(s.base), perBedroom: num(s.perBedroom), perBathroom: num(s.perBathroom), minimum: num(s.minimum),
        minutes: { base: num(s.mBase, 60), perBedroom: num(s.mBed), perBathroom: num(s.mBath) },
        frequencies: (s.frequencies ?? []).filter((f) => config.frequencies.some((x) => x.id === f)).length ? s.frequencies.filter((f) => config.frequencies.some((x) => x.id === f)) : [config.frequencies[0].id],
      }));
      break;
    }
    case 'frequencies': {
      const rows = ids(parse<Frequency & { pct: number }>(fd, 'frequencies'), (f) => f.label).filter((f) => f.label?.trim());
      if (!rows.length) { error = 'Keep at least one frequency.'; break; }
      config.frequencies = rows.map((f) => ({ id: f.id, label: f.label.trim(), discountBps: Math.round(num(f.pct) * 100), ...(f.popular ? { popular: true } : {}) }));
      const valid = new Set(config.frequencies.map((f) => f.id));
      for (const s of config.services) { s.frequencies = s.frequencies.filter((f) => valid.has(f)); if (!s.frequencies.length) s.frequencies = [config.frequencies[0].id]; }
      break;
    }
    case 'extras': {
      config.extras = ids(parse<Extra>(fd, 'extras'), (e) => e.label).filter((e) => e.label?.trim()).map((e) => ({
        id: e.id, label: e.label.trim(), icon: e.icon || undefined, price: num(e.price), minutes: num(e.minutes), ...(e.repeat ? { repeat: true } : {}), ...(num(e.maxQty) > 1 ? { maxQty: num(e.maxQty), unit: e.unit || undefined } : {}),
      }));
      config.modifiers = ids(parse<Modifier>(fd, 'modifiers'), (m) => m.label).filter((m) => m.label?.trim()).map((m) => ({ id: m.id, label: m.label.trim(), hint: m.hint || undefined, amount: num(m.amount), minutes: num(m.minutes) || undefined }));
      break;
    }
    case 'home': {
      const opt = (k: string) => ids(parse<Option>(fd, k), (o) => o.label).filter((o) => o.label?.trim()).map((o) => ({ id: o.id, label: o.label.trim(), add: num(o.add) }));
      const sqftBands = opt('sqftBands'), homeTypes = opt('homeTypes');
      if (!sqftBands.length || !homeTypes.length) { error = 'Keep at least one size and one home type.'; break; }
      config.home = {
        bedrooms: { min: num(fd.get('bedMin')), max: Math.max(num(fd.get('bedMin')), num(fd.get('bedMax'), 6)), zeroLabel: String(fd.get('zeroLabel') ?? '').trim() || undefined },
        bathrooms: { min: num(fd.get('bathMin'), 1), max: Math.max(num(fd.get('bathMin'), 1), num(fd.get('bathMax'), 5)), step: fd.get('halfBaths') ? 0.5 : 1 },
        sqftBands, homeTypes,
      };
      break;
    }
    case 'areas': {
      const rows = parse<ServiceArea & { pct: number }>(fd, 'areas').filter((a) => String(a.prefix ?? '').trim());
      if (!rows.length) { error = 'Add at least one service area.'; break; }
      config.serviceAreas = rows.map((a) => ({ prefix: String(a.prefix).toUpperCase().replace(/\s/g, ''), label: String(a.label ?? '').trim() || String(a.prefix), taxRateBps: Math.round(num(a.pct) * 100), taxLabel: String(a.taxLabel ?? '').trim() || undefined }));
      break;
    }
    case 'cancellation': {
      settings.cancellation = readFlat(fd, 'cancellation', settings.cancellation);
      settings.cancellation.providerShareBps = Math.round(num(fd.get('providerSharePct')) * 100);
      config.policies = {
        included: String(fd.get('included') ?? '').split('\n').map((x) => x.trim()).filter(Boolean),
        notIncluded: String(fd.get('notIncluded') ?? '').split('\n').map((x) => x.trim()).filter(Boolean),
        cancellation: String(fd.get('policyText') ?? '').trim() || undefined,
      };
      break;
    }
    case 'payments': {
      if (!company.onlinePayments) {
        // Offline only: the owner sets the wording, nothing about cards.
        const label = String(fd.get('general.cashLabel') ?? '').trim();
        if (label) settings.general.cashLabel = label.slice(0, 40);
        settings.general.acceptCash = true;
        config.payment = { ...config.payment, mode: 'none', note: String(fd.get('paymentNote') ?? '').trim().slice(0, 200) || undefined };
        break;
      }
      const before = settings.payment;
      settings.payment = readFlat(fd, 'payment', settings.payment);
      if (!settings.payment.stripeSecretKey) settings.payment.stripeSecretKey = before.stripeSecretKey; // blank field = keep current key
      if (fd.get('clearStripe')) { settings.payment.stripeSecretKey = ''; settings.payment.stripePublishableKey = ''; }
      if (settings.payment.stripeSecretKey && !/^(sk|rk)_(test|live)_/.test(settings.payment.stripeSecretKey)) { error = 'That does not look like a Stripe secret key (sk_live_... or sk_test_...).'; break; }
      const mode = String(fd.get('paymentMode') || config.payment.mode) as CompanyConfig['payment']['mode'];
      config.payment = { ...config.payment, mode, note: String(fd.get('paymentNote') ?? '').trim() || undefined };
      break;
    }
    case 'providers': settings.provider = readFlat(fd, 'provider', settings.provider); break;
    case 'winback': settings.winback = readFlat(fd, 'winback', settings.winback); settings.winback.coupon = normalizeCode(settings.winback.coupon); break;
    case 'emails': {
      const before = settings.emailBrand;
      settings.emailBrand = readFlat(fd, 'emailBrand', settings.emailBrand);
      const e = settings.emailBrand;
      e.logoWidth = Math.min(320, Math.max(60, e.logoWidth || 160));
      if (!(await featureOn(company, 'removeBranding'))) e.showPoweredBy = true;
      if (!['logo', 'band', 'centered'].includes(e.header)) e.header = before.header;
      if (!['rounded', 'pill', 'square'].includes(e.buttonShape)) e.buttonShape = before.buttonShape;
      if (!['system', 'arial', 'georgia', 'verdana', 'trebuchet'].includes(e.font)) e.font = before.font;
      for (const k of ['brandColor', 'buttonColor', 'background'] as const) if (e[k] && !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(e[k])) e[k] = before[k];
      for (const k of ['website', 'facebook', 'instagram', 'google'] as const) if (e[k] && !/^https?:\/\//.test(e[k])) e[k] = `https://${e[k]}`;
      // A new logo comes in as a small PNG made in the browser; it's stored here and served from /brand/<key>/logo.
      const logoData = String(fd.get('logoData') ?? '');
      const db0 = await getDb();
      if (fd.get('logoRemove') === '1') {
        await db0.delete(schema.appKeys).where(eq(schema.appKeys.key, `email-logo:${company.key}`));
        e.logoUrl = '';
      } else if (logoData.startsWith('data:image/')) {
        const m = logoData.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
        if (!m || m[2].length > 700_000) { error = 'That logo is too big. Use an image under 500 KB.'; break; }
        const value = { mime: m[1], data: m[2] };
        await db0.insert(schema.appKeys).values({ key: `email-logo:${company.key}`, value }).onConflictDoUpdate({ target: schema.appKeys.key, set: { value } });
        const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
        e.logoUrl = `${base}/brand/${company.key}/logo?v=${Date.now().toString(36)}`;
      } else e.logoUrl = before.logoUrl;
      break;
    }
    case 'memberships': {
      settings.memberships.enabled = fd.get('memberships.enabled') === 'on';
      settings.memberships.plans = ids(parse<{ id?: string; name: string; monthly: number; discountPct: number; perks: string }>(fd, 'plans').filter((p) => p.name?.trim()), (p) => p.name)
        .map((p) => ({ id: p.id, name: p.name.trim(), monthly: Math.max(0, num(p.monthly)), discountPct: Math.min(90, Math.max(0, num(p.discountPct))), perks: String(p.perks ?? '').trim() }));
      if (settings.memberships.enabled && !settings.memberships.plans.length) error = 'Add at least one plan.';
      break;
    }
    case 'locations': {
      const rows = parse<{ id?: string; name: string; prefixes: string; pct: number; phone: string; email: string; address: string; active: boolean }>(fd, 'locations').filter((r) => r.name?.trim());
      const db = await getDb();
      const existing = await db.select().from(schema.locations).where(eq(schema.locations.companyId, company.id));
      const keep = new Set<number>();
      for (const r of rows) {
        const values = { name: r.name.trim(), postalPrefixes: String(r.prefixes ?? '').toUpperCase().split(/[\s,]+/).map((x) => x.replace(/[^A-Z0-9]/g, '')).filter(Boolean),
          priceAdjustBps: Math.round(Math.max(-90, Math.min(200, num(r.pct))) * 100), phone: String(r.phone ?? '').trim(), email: String(r.email ?? '').trim(), address: String(r.address ?? '').trim(), active: r.active !== false };
        const id = Number(r.id);
        if (id && existing.some((e) => e.id === id)) { await db.update(schema.locations).set(values).where(eq(schema.locations.id, id)); keep.add(id); }
        else { const [n] = await db.insert(schema.locations).values({ companyId: company.id, ...values }).returning(); keep.add(n.id); }
      }
      // Removed rows are switched off rather than deleted, so old bookings keep their location.
      for (const e of existing) {
        if (keep.has(e.id)) continue;
        const [used] = await db.select({ id: schema.bookings.id }).from(schema.bookings).where(eq(schema.bookings.locationId, e.id)).limit(1);
        if (used) { if (e.active) await db.update(schema.locations).set({ active: false }).where(eq(schema.locations.id, e.id)); }
        else { await db.update(schema.users).set({ locationId: null }).where(eq(schema.users.locationId, e.id)); await db.delete(schema.locations).where(eq(schema.locations.id, e.id)); }
      }
      break;
    }
    case 'customers': settings.customer = readFlat(fd, 'customer', settings.customer); break;
    case 'marketing': {
      settings.marketing = readFlat(fd, 'marketing', settings.marketing);
      settings.marketing.dailyDiscounts = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), Math.min(90, Math.max(0, num(fd.get(`daily${d}`))))]).filter(([, v]) => Number(v) > 0));
      break;
    }
    case 'leads': {
      settings.leads = readFlat(fd, 'leads', settings.leads);
      settings.leads.followUp2Coupon = normalizeCode(settings.leads.followUp2Coupon);
      const steps: Record<string, string[]> = { ...settings.leads.steps };
      for (const k of Object.keys(DEFAULT_SETTINGS.leads.steps)) if (fd.has(`steps.${k}`)) steps[k] = String(fd.get(`steps.${k}`)).split('\n').map((x) => x.trim()).filter(Boolean);
      settings.leads.steps = steps;
      break;
    }
    case 'fields': {
      const m = (k: string, allowed: string[], def: string) => { const v = String(fd.get(k) ?? def); return (allowed.includes(v) ? v : def) as 'required' | 'optional' | 'hidden'; };
      const all = ['required', 'optional', 'hidden'];
      const rows = parse<{ id?: string; label: string; type: string; options: string; required: boolean; help: string }>(fd, 'questions').filter((q) => q.label?.trim());
      const questions = ids(rows, (q) => q.label).map((q) => {
        const type = (['text', 'textarea', 'select', 'yesno'].includes(q.type) ? q.type : 'text') as 'text' | 'textarea' | 'select' | 'yesno';
        const options = type === 'select' ? String(q.options ?? '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30) : undefined;
        return { id: q.id!, label: q.label.trim().slice(0, 200), type, ...(options?.length ? { options } : {}), ...(q.required ? { required: true } : {}), ...(q.help?.trim() ? { help: q.help.trim().slice(0, 200) } : {}) };
      });
      const bad = questions.find((q) => q.type === 'select' && !q.options?.length);
      if (bad) { error = `Add at least one dropdown choice for "${bad.label}".`; break; }
      config.form = {
        lastName: m('f_lastName', all, 'required'), phone: m('f_phone', all, 'required'), unit: m('f_unit', all, 'optional'),
        access: m('f_access', ['optional', 'hidden'], 'optional'), notes: m('f_notes', all, 'optional'),
        notesLabel: String(fd.get('f_notesLabel') ?? '').trim().slice(0, 80) || undefined, questions,
      };
      break;
    }
    case 'checklists': {
      const rows = parse<{ id?: string; name: string; serviceIds: string[]; items: string }>(fd, 'checklists').filter((c) => c.name?.trim());
      settings.checklists = ids(rows, (c) => c.name).map((c) => ({
        id: c.id, name: c.name.trim(), serviceIds: c.serviceIds ?? [],
        items: String(c.items ?? '').split('\n').map((x) => x.trim()).filter(Boolean).map((label, i) => ({ id: `i${i + 1}`, label })),
      }));
      break;
    }
    case 'notifications': {
      const n: CompanySettings['notifications'] = {};
      for (const t of TEMPLATES) {
        const subject = String(fd.get(`${t.key}.subject`) ?? '').trim(), body = String(fd.get(`${t.key}.body`) ?? '').trim();
        n[t.key] = { email: fd.get(`${t.key}.email`) === 'on', sms: fd.get(`${t.key}.sms`) === 'on', ...(subject && subject !== t.subject ? { subject } : {}), ...(body && body !== t.body ? { body } : {}) };
      }
      settings.notifications = n;
      break;
    }
    case 'sms': {
      const before = settings.sms;
      settings.sms = readFlat(fd, 'sms', settings.sms);
      if (!settings.sms.twilioToken) settings.sms.twilioToken = before.twilioToken;
      break;
    }
    case 'form': {
      allowedOrigins = String(fd.get('allowedOrigins') ?? '').split(/[\s,]+/).map((o) => o.trim().replace(/\/$/, '')).filter((o) => /^https?:\/\/[^/]+$/.test(o));
      break;
    }
    default: redirect('/admin/settings');
  }
  if (error) redirect(`${back}?error=${encodeURIComponent(error)}`);
  settings.onboarding = { ...settings.onboarding, done: [...new Set([...(settings.onboarding?.done ?? []), section])] };
  const db = await getDb();
  await db.update(schema.companies).set({ settings, config, allowedOrigins, name: config.company.name }).where(eq(schema.companies.id, company.id));
  await logActivity(company.id, user, 'Changed settings', 'settings', company.id, { section });
  revalidatePath('/admin', 'layout');
  // Email design: "Save and send me a test" mails one example to the person editing.
  const testKey = String(fd.get('sendTest') ?? '');
  if (section === 'emails' && testKey) {
    const fresh = { ...company, settings, config };
    const sample = sampleEmails(fresh).find((x) => x.key === testKey) ?? sampleEmails(fresh)[0];
    const subject = `[Test] ${sample.subject}`;
    const r = await sendBrandedEmail(fresh, user.email, subject, sample.body);
    await db.insert(schema.messages).values({ companyId: company.id, channel: 'email', template: sample.key, to: user.email, subject, body: sample.body, status: r.status, error: r.error ?? null });
    const msg = r.status === 'sent' ? `Saved. Test email sent to ${user.email}.` : r.status === 'failed' ? `Saved, but the test email failed: ${r.error}` : `Saved. Email isn't connected yet, so the test was only written to Logs.`;
    redirect(`${back}?${r.status === 'failed' ? 'error' : 'msg'}=${encodeURIComponent(msg)}`);
  }
  redirect(`${back}?msg=Saved.`);
}
