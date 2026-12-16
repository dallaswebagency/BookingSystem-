import Link from 'next/link';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { currentUser } from '@/lib/auth';
import { withDefaults } from '@/lib/settings';
import { activeMembership } from '@/lib/memberships';
import { setupIntentFor, stripeFor } from '@/lib/payments';
import { PublicShell } from '@/components/PublicShell';
import { StripeForm } from '@/components/StripeForm';
import { Flash } from '@/components/ui';
import { moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Membership' };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const { key } = await params;
  const sp = await searchParams;
  const company = await companyByKey(key);
  if (!company) notFound();
  const s = withDefaults(company.settings);
  const fmt = moneyFor(company.config);
  const ctx = await currentUser('portal');
  const me = ctx && ctx.company.id === company.id ? ctx.user : null;
  const current = me ? await activeMembership(company.id, me.id) : null;
  const pick = s.memberships.plans.find((p) => p.id === one(sp.plan));
  const canPay = !!stripeFor(company);
  if (!s.memberships.enabled || !s.memberships.plans.length) return <PublicShell company={company}><div className="card mx-auto max-w-lg p-6"><h1 className="text-[22px] font-semibold">Memberships</h1><p className="mt-2 text-muted">{company.config.company.name} doesn&apos;t offer memberships right now.</p></div></PublicShell>;

  let checkout: React.ReactNode = null;
  if (pick && me && canPay && !current) {
    const si = await setupIntentFor(company, me, `membership:${pick.id}`).catch(() => null);
    if (si) checkout = (
      <div className="card mx-auto mt-6 max-w-lg p-6">
        <h2 className="text-[18px] font-semibold">Join {pick.name}: {fmt(Math.round(pick.monthly * 100))} a month</h2>
        <p className="mb-4 mt-1 text-muted">Charged today and then monthly. Cancel any time from your account.</p>
        <StripeForm publishableKey={si.publishableKey} clientSecret={si.clientSecret} mode="setup" confirmUrl={`/api/member/${key}/confirm?plan=${pick.id}`} doneUrl={`/member/${key}?joined=1`} button={`Join for ${fmt(Math.round(pick.monthly * 100))}/month`} brand={company.config.company.brandColor} />
      </div>
    );
  }
  return (
    <PublicShell company={company} wide>
      <Flash msg={one(sp.joined) ? 'Welcome! Your membership is active and your discount applies to every clean from now on.' : undefined} error={one(sp.error) || undefined} />
      <div className="mx-auto max-w-2xl text-center"><h1 className="text-[28px] font-semibold">Become a member</h1><p className="mt-2 text-muted">Save on every clean with {company.config.company.name}. Cancel any time.</p></div>
      {current && <p className="card mx-auto mt-5 max-w-lg border-emerald-200 bg-emerald-50 p-4 text-center">You&apos;re a <b>{current.planName}</b> member. <Link href={`/portal/${key}/profile`} className="underline">Manage it in your account</Link>.</p>}
      <div className="mx-auto mt-6 flex max-w-4xl flex-wrap justify-center gap-4">
        {s.memberships.plans.map((p) => (
          <div key={p.id} className={`card flex w-full flex-col p-6 sm:w-72 ${pick?.id === p.id ? 'ring-2 ring-brand-600' : ''}`}>
            <h2 className="text-[18px] font-semibold">{p.name}</h2>
            <p className="mt-2"><span className="text-[30px] font-bold">{fmt(Math.round(p.monthly * 100))}</span><span className="text-muted"> / month</span></p>
            <p className="mt-1 font-medium text-brand-700">{p.discountPct}% off every clean</p>
            <ul className="mt-3 flex-1 space-y-1 text-[14.5px]">{p.perks.split('\n').filter((x) => x && !/% off every clean$/i.test(x.trim())).map((x, i) => <li key={i}>✓ {x}</li>)}</ul>
            {current ? null : me ? (canPay ? <Link href={`/member/${key}?plan=${p.id}`} className="btn-primary mt-4">Choose {p.name}</Link> : <p className="mt-4 text-muted">Call {company.config.company.phone || 'us'} to join.</p>)
              : <Link href={`/portal/${key}/login?next=${encodeURIComponent(`/member/${key}?plan=${p.id}`)}`} className="btn-primary mt-4">Log in to join</Link>}
          </div>
        ))}
      </div>
      {!me && <p className="mt-5 text-center text-muted">New to {company.config.company.name}? <a href={`/book/${key}`} className="underline">Book your first clean</a>, then join from your account.</p>}
      {checkout}
    </PublicShell>
  );
}
