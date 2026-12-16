import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { joinMembership } from '@/lib/memberships';
import { stripeFor } from '@/lib/payments';

/** After the card form succeeds: save the card on a new membership and take the first month. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const ctx = await currentUser('portal');
  if (!ctx || ctx.company.key !== key) return NextResponse.json({ message: 'Please log in again.' }, { status: 401 });
  const planId = new URL(req.url).searchParams.get('plan') ?? '';
  const { setupIntentId } = await req.json().catch(() => ({ setupIntentId: '' }));
  const stripe = stripeFor(ctx.company);
  if (!stripe || !setupIntentId) return NextResponse.json({ message: 'Card payments are not set up.' }, { status: 422 });
  const si = await stripe.setupIntents.retrieve(setupIntentId);
  const customer = typeof si.customer === 'string' ? si.customer : si.customer?.id;
  if (si.status !== 'succeeded' || !si.payment_method || si.metadata?.booking !== `membership:${planId}` || customer !== ctx.user.profile.stripeCustomerId)
    return NextResponse.json({ message: 'That card could not be confirmed. Please try again.' }, { status: 422 });
  const pm = typeof si.payment_method === 'string' ? si.payment_method : si.payment_method.id;
  try { await joinMembership(ctx.company, ctx.user, planId, { billing: 'card', paymentMethod: pm, actor: ctx.user }); }
  catch (e) { return NextResponse.json({ message: (e as Error).message }, { status: 422 }); }
  return NextResponse.json({ ok: true });
}
