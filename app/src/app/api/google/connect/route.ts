import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { authUrl, googleConfigured } from '@/lib/gcal';

/** Start "Connect Google Calendar" for the logged-in office user (?area=admin) or provider (?area=pro). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const area = url.searchParams.get('area') === 'pro' ? 'pro' : 'admin';
  const ctx = await currentUser(area);
  const back = area === 'pro' && ctx ? `/pro/${ctx.company.key}/schedule` : '/admin/settings/calendar';
  if (!ctx) return NextResponse.redirect(new URL(area === 'pro' ? '/' : '/admin/login', req.url));
  if (!googleConfigured()) return NextResponse.redirect(new URL(`${back}?error=${encodeURIComponent('Google Calendar is not set up on this server yet (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).')}`, req.url));
  return NextResponse.redirect(authUrl(ctx.user.id, area));
}
