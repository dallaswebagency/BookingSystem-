import { handleStripeEvent, platformStripe } from '@/lib/billing';

// Stripe sends subscription events here (Stripe Dashboard > Developers > Webhooks for the platform account):
// checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated and .deleted
export async function POST(req: Request) {
  const stripe = platformStripe();
  const secret = process.env.PLATFORM_STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return new Response('Not set up', { status: 503 });
  const raw = await req.text();
  let event;
  try { event = stripe.webhooks.constructEvent(raw, req.headers.get('stripe-signature') ?? '', secret); } catch { return new Response('Bad signature', { status: 400 }); }
  try { await handleStripeEvent(event); } catch (e) { console.error(e); return new Response('Error', { status: 500 }); }
  return Response.json({ received: true });
}
