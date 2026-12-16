import Link from 'next/link';
import { desc, eq, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { PageHeader, Tabs, Empty, Flash } from '@/components/ui';
import { moneyFor, WEEKDAYS } from '@/lib/format';
import { one, type SP } from '@/lib/params';
import { couponAction, giftCardAdminAction, campaignAction } from '../growth-actions';

export const metadata = { title: 'Marketing' };

export default async function Marketing({ searchParams }: { searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const sp = await searchParams;
  const tab = one(sp.tab) || 'coupons';
  const db = await getDb();
  const fmt = moneyFor(company.config);
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  let body: React.ReactNode;
  if (tab === 'gift') {
    const cards = await db.select().from(schema.giftCards).where(eq(schema.giftCards.companyId, company.id)).orderBy(desc(schema.giftCards.createdAt)).limit(300);
    body = <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="card overflow-x-auto">{cards.length === 0 ? <Empty>No gift cards yet. Share {appUrl}/gift/{company.key}</Empty> : (
        <table className="table min-w-[700px]"><thead><tr><th>Code</th><th>From → to</th><th>Value</th><th>Balance</th><th>Status</th><th /></tr></thead>
          <tbody>{cards.map((g) => <tr key={g.id}><td className="font-mono">{g.code}</td><td>{g.purchaserName} → {g.recipientName}<div className="text-[12px] text-muted">{g.recipientEmail}</div></td><td>{fmt(g.initialCents)}</td>
            <td><form action={giftCardAdminAction} className="flex gap-1"><input type="hidden" name="id" value={g.id} /><input type="hidden" name="op" value="balance" /><input name="balance" type="number" step="0.01" defaultValue={g.balanceCents / 100} className="input w-24 py-1" /><button className="btn-ghost btn-sm">Set</button></form></td>
            <td>{!g.paid ? <span className="pill bg-amber-50 text-amber-700">Not paid</span> : g.active ? <span className="pill bg-emerald-50 text-emerald-700">Active</span> : <span className="pill bg-zinc-100">Off</span>}</td>
            <td className="whitespace-nowrap text-right">{!g.paid && <form action={giftCardAdminAction} className="inline"><input type="hidden" name="id" value={g.id} /><input type="hidden" name="op" value="paid" /><button className="btn-ghost btn-sm">Mark paid & send</button></form>}{' '}
              <form action={giftCardAdminAction} className="inline"><input type="hidden" name="id" value={g.id} /><input type="hidden" name="op" value="toggle" /><button className="btn-ghost btn-sm">{g.active ? 'Turn off' : 'Turn on'}</button></form></td></tr>)}</tbody></table>
      )}</div>
      <form action={giftCardAdminAction} className="card h-fit space-y-3 p-5"><h2 className="font-semibold">Issue a gift card</h2><input type="hidden" name="op" value="create" />
        <label className="block"><span className="label">Amount</span><input name="amount" type="number" step="0.01" className="input" required /></label>
        <input name="recipientName" placeholder="Recipient name" className="input" /><input name="recipientEmail" type="email" placeholder="Recipient email (we email the code)" className="input" />
        <input name="purchaserName" placeholder="From (blank = your company)" className="input" /><textarea name="message" placeholder="Message" rows={2} className="input" />
        <button className="btn-primary w-full">Create</button><p className="text-[12.5px] text-muted">For giveaways and paid-in-person cards. Customers can buy online at /gift/{company.key}.</p></form>
    </div>;
  } else if (tab === 'campaigns') {
    const sent = await db.select().from(schema.activityLogs).where(sql`${schema.activityLogs.companyId} = ${company.id} and ${schema.activityLogs.action} = 'Sent campaign'`).orderBy(desc(schema.activityLogs.createdAt)).limit(20);
    body = <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <form action={campaignAction} className="card space-y-3 p-5">
        <h2 className="font-semibold">Send an email (and text) to your customers</h2>
        <label className="block"><span className="label">Who</span><select name="segment" className="input"><option value="all">All customers</option><option value="recurring">Recurring customers</option><option value="one_time">One-time customers with nothing booked</option><option value="lapsed">No clean in the last 60 days</option><option value="never">Signed up but never booked</option></select></label>
        <label className="block"><span className="label">Subject</span><input name="subject" className="input" placeholder="Spring clean special: 20% off" /></label>
        <label className="block"><span className="label">Message</span><textarea name="message" rows={6} className="input" placeholder={'Hi {{first_name}},\n\nBook a deep clean this month and save 20% with code SPRING20: {{book_link}}'} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="sms" /> Also send as a text to customers who allow texts</label>
        <p className="text-[12.5px] text-muted">Short codes: {'{{first_name}} {{company_name}} {{book_link}}'}. Customers who opted out of emails or marketing are skipped.</p>
        <button className="btn-primary">Send now</button>
      </form>
      <div className="card h-fit p-5"><h2 className="mb-2 font-semibold">Sent</h2>{sent.length === 0 ? <p className="text-muted">No campaigns yet.</p> : <ul className="space-y-2">{sent.map((x) => <li key={x.id} className="text-[13.5px]"><b>{String(x.details.subject || 'Campaign')}</b><div className="text-muted">{String(x.details.recipients)} people · {String(x.details.segment)} · {x.createdAt.toLocaleDateString()}</div></li>)}</ul>}</div>
    </div>;
  } else {
    const coupons = await db.select().from(schema.coupons).where(eq(schema.coupons.companyId, company.id)).orderBy(desc(schema.coupons.createdAt));
    const daily = Object.entries(settings.marketing.dailyDiscounts);
    body = <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <div className="card overflow-x-auto">{coupons.length === 0 ? <Empty>No coupons yet.</Empty> : (
          <table className="table min-w-[640px]"><thead><tr><th>Code</th><th>Discount</th><th>Rules</th><th>Used</th><th /></tr></thead>
            <tbody>{coupons.map((c) => <tr key={c.id} className={c.active ? '' : 'opacity-50'}><td className="font-mono font-semibold">{c.code}</td><td>{c.type === 'percent' ? `${c.amount / 100}%` : fmt(c.amount)}{c.recurringToo ? ' every visit' : ' first visit'}</td>
              <td className="text-[13px] text-muted">{[c.newCustomersOnly && 'New customers', c.oncePerCustomer && 'Once each', c.validFrom && `From ${c.validFrom}`, c.validTo && `Until ${c.validTo}`].filter(Boolean).join(' · ') || 'Anyone'}</td>
              <td>{c.uses}{c.maxUses ? ` / ${c.maxUses}` : ''}</td>
              <td className="text-right"><form action={couponAction}><input type="hidden" name="op" value="toggle" /><input type="hidden" name="id" value={c.id} /><button className="btn-ghost btn-sm">{c.active ? 'Turn off' : 'Turn on'}</button></form></td></tr>)}</tbody></table>
        )}</div>
        <div className="card p-5"><h2 className="mb-1 font-semibold">Daily discounts</h2><p className="text-muted">{daily.length ? daily.map(([d, p]) => `${WEEKDAYS[Number(d)]} ${p}% off`).join(' · ') : 'None set.'} <Link href="/admin/settings/marketing" className="text-brand-700 underline">Change</Link></p></div>
        <div className="card p-5"><h2 className="mb-1 font-semibold">Referrals</h2><p className="text-muted">{settings.marketing.referralsEnabled ? `On: friends get ${fmt(settings.marketing.refereeDiscount * 100)} off, referrers earn ${fmt(settings.marketing.referrerCredit * 100)}.` : 'Off.'} <Link href="/admin/settings/marketing" className="text-brand-700 underline">Change</Link></p></div>
      </div>
      <form action={couponAction} className="card h-fit space-y-3 p-5">
        <h2 className="font-semibold">New coupon</h2>
        <input name="code" placeholder="CODE" className="input font-mono uppercase" required />
        <div className="flex gap-2"><select name="type" className="input w-28"><option value="percent">%</option><option value="flat">$ off</option></select><input name="amount" type="number" step="0.01" placeholder="Amount" className="input" required /></div>
        <div className="grid grid-cols-2 gap-2"><label><span className="label">Starts</span><input type="date" name="validFrom" className="input" /></label><label><span className="label">Ends</span><input type="date" name="validTo" className="input" /></label></div>
        <input name="maxUses" type="number" placeholder="Max uses (blank = no limit)" className="input" />
        <label className="flex items-center gap-2"><input type="checkbox" name="oncePerCustomer" defaultChecked /> Once per customer</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="newCustomersOnly" /> New customers only</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="recurringToo" /> Discount every recurring visit</label>
        <button className="btn-primary w-full">Create coupon</button>
        <p className="text-[12.5px] text-muted">Share a link that fills the code in: {appUrl}/book/{company.key}?coupon=CODE</p>
      </form>
    </div>;
  }
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Marketing" sub="Coupons, gift cards, campaigns and the discounts that fill slow days." />
      <Tabs current={tab} items={[{ key: 'coupons', label: 'Coupons & discounts', href: '/admin/marketing' }, { key: 'gift', label: 'Gift cards', href: '/admin/marketing?tab=gift' }, { key: 'campaigns', label: 'Campaigns', href: '/admin/marketing?tab=campaigns' }]} />
      {body}
    </>
  );
}
