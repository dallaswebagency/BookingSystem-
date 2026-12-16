import 'server-only';
import { NextResponse } from 'next/server';
import type { Company } from '@/db/schema';
import { companyByKey } from './company';

// The public booking API is called from customers' own websites, so it answers CORS for the
// company's allowed domains (or any domain while the list is empty, which makes first setup painless).

export function corsHeaders(company: Company | null, origin: string | null): Record<string, string> {
  const allowed = company?.allowedOrigins ?? [];
  const ok = origin && (allowed.length === 0 || allowed.some((a) => origin === a.replace(/\/$/, '')));
  return ok ? { 'Access-Control-Allow-Origin': origin!, Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept', 'Access-Control-Max-Age': '600' } : { Vary: 'Origin' };
}

export function json(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return NextResponse.json(body, { status: init.status ?? 200, headers: { 'Cache-Control': 'no-store', ...init.headers } });
}

export const apiError = (code: string, message: string, status = 422, headers?: Record<string, string>) => json({ error: code, message }, { status, headers });

export async function withCompany(req: Request, key: string, fn: (company: Company, headers: Record<string, string>) => Promise<Response>) {
  const company = await companyByKey(key);
  const headers = corsHeaders(company, req.headers.get('origin'));
  if (!company) return apiError('not_found', 'Unknown company.', 404, headers);
  if (company.status === 'suspended') return apiError('paused', 'Online booking is paused right now. Please call us to book.', 403, headers);
  try {
    return await fn(company, headers);
  } catch (e) {
    const err = e as Error & { code?: string };
    if (err.code) return apiError(err.code, err.message, 422, headers);
    console.error(e);
    return apiError('server_error', 'Something went wrong. Please try again.', 500, headers);
  }
}

// Simple in-memory rate limit for POST /bookings: 10 per IP per 10 minutes per company.
const hits = new Map<string, number[]>();
export function rateLimited(key: string, limit = 10, windowMs = 600_000) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > limit;
}
