import { NextResponse } from 'next/server';
import { companyByKey } from '@/lib/company';
import { withDefaults } from '@/lib/settings';
import { recordInbound, twilioSignatureOk, webhookUrl } from '@/lib/inbox';

const twiml = (status = 200) => new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { status, headers: { 'Content-Type': 'text/xml' } });

/** Twilio "A message comes in" webhook. Paste this URL into the phone number's settings in Twilio. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const company = await companyByKey(key);
  if (!company) return twiml(404);
  const form = await req.formData();
  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) fields[k] = String(v);
  const token = withDefaults(company.settings).sms.twilioToken;
  if (!twilioSignatureOk(token, webhookUrl(company), fields, req.headers.get('x-twilio-signature') ?? '')) return twiml(403);
  const media = Array.from({ length: Number(fields.NumMedia ?? 0) }, (_, i) => fields[`MediaUrl${i}`]).filter(Boolean);
  await recordInbound(company, fields.From ?? '', fields.Body ?? '', media);
  return twiml();
}
