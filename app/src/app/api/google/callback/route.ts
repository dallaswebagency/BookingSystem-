import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { connectFromCode, readState, syncAllCalendars, refreshBusy } from '@/lib/gcal';
import { logActivity } from '@/lib/log';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const state = readState(url.searchParams.get('state') ?? '');
  const area = state?.area ?? 'admin';
  const ctx = await currentUser(area);
  const back = (q: string) => NextResponse.redirect(new URL(`${area === 'pro' && ctx ? `/pro/${ctx.company.key}/schedule` : '/admin/settings/calendar'}?${q}`, req.url));
  if (!state || !ctx || ctx.user.id !== state.userId) return back(`error=${encodeURIComponent('That sign-in did not match. Please try again.')}`);
  const code = url.searchParams.get('code');
  if (!code) return back(`error=${encodeURIComponent(url.searchParams.get('error') === 'access_denied' ? 'Google Calendar was not connected.' : 'Google did not send a code. Please try again.')}`);
  try {
    await connectFromCode(ctx.user, code);
    await logActivity(ctx.company.id, ctx.user, 'Connected Google Calendar', 'user', ctx.user.id);
    await syncAllCalendars(ctx.company);
    await refreshBusy(ctx.company, true);
  } catch (e) { return back(`error=${encodeURIComponent((e as Error).message)}`); }
  return back(`msg=${encodeURIComponent('Google Calendar connected. Your jobs are on it now.')}`);
}
