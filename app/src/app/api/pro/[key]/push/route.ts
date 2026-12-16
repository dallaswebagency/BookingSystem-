import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { removeSubscription, saveSubscription, vapidKeys } from '@/lib/push';

async function me(key: string) {
  const ctx = await currentUser('pro');
  return ctx && ctx.company.key === key ? ctx : null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!(await me((await params).key))) return NextResponse.json({ error: 'login' }, { status: 401 });
  return NextResponse.json({ publicKey: (await vapidKeys()).publicKey });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const ctx = await me((await params).key);
  if (!ctx) return NextResponse.json({ error: 'login' }, { status: 401 });
  try { await saveSubscription(ctx.company.id, ctx.user.id, await req.json(), req.headers.get('user-agent') ?? ''); }
  catch { return NextResponse.json({ error: 'bad_subscription' }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!(await me((await params).key))) return NextResponse.json({ error: 'login' }, { status: 401 });
  const { endpoint } = await req.json().catch(() => ({ endpoint: '' }));
  if (endpoint) await removeSubscription(endpoint);
  return NextResponse.json({ ok: true });
}
