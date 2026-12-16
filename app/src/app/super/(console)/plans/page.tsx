import { redirect } from 'next/navigation';
import { platformSettings } from '@/lib/platform';
import { requireSuper } from '@/lib/super';
import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { savePlansAction } from '../../platform-actions';

export const metadata = { title: 'Plans' };

export default async function Plans({ searchParams }: { searchParams: SP }) {
  const sa = await requireSuper();
  if (sa.agencyId) redirect('/super');
  const sp = await searchParams;
  const p = await platformSettings();
  const n = 'input py-1.5';
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Plans and trial" sub="What companies pay for Cleaning Digital and what each plan includes. 0 means unlimited." />
      <form action={savePlansAction} className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-3">
          {p.plans.map((x) => (
            <div key={x.id} className="card space-y-3 p-5">
              <input type="hidden" name="id" value={x.id} />
              <div className="flex items-center justify-between"><input name="name" defaultValue={x.name} className="input max-w-[60%] text-[16px] font-semibold" /><label className="flex items-center gap-1.5 text-[13.5px]"><input type="checkbox" name="active" value={x.id} defaultChecked={x.active} /> On sale</label></div>
              <div className="grid grid-cols-[1fr_90px] gap-2"><label><span className="label">Price per month</span><input name="price" type="number" step="0.01" defaultValue={x.price} className={n} /></label><label><span className="label">Currency</span><input name="currency" defaultValue={x.currency} className={n} /></label></div>
              <label className="block"><span className="label">Short description</span><input name="blurb" defaultValue={x.blurb} className={n} /></label>
              <div className="grid grid-cols-3 gap-2">
                <label><span className="label">Cleaners</span><input name="maxProviders" type="number" defaultValue={x.maxProviders} className={n} /></label>
                <label><span className="label">Bookings/mo</span><input name="maxBookingsMonth" type="number" defaultValue={x.maxBookingsMonth} className={n} /></label>
                <label><span className="label">Locations</span><input name="maxLocations" type="number" defaultValue={x.maxLocations} className={n} /></label>
              </div>
              <div className="space-y-1.5 text-[14px]">
                <label className="flex items-center gap-2"><input type="checkbox" name="sms" value={x.id} defaultChecked={x.sms} /> Text messages and inbox</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="ai" value={x.id} defaultChecked={x.ai} /> AI price from photos</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="removeBranding" value={x.id} defaultChecked={x.removeBranding} /> Can remove &quot;Booking by Cleaning Digital&quot;</label>
              </div>
              <p className="text-[12px] text-muted">Plan id: {x.id}</p>
            </div>
          ))}
        </div>
        <section className="card grid gap-3 p-5 md:grid-cols-4">
          <label><span className="label">Free trial (days)</span><input name="trialDays" type="number" defaultValue={p.trialDays} className="input" /></label>
          <label><span className="label">Trial includes the features of</span><select name="trialPlan" defaultValue={p.trialPlan} className="input">{p.plans.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label><span className="label">Grace days before pausing</span><input name="graceDays" type="number" defaultValue={p.graceDays} className="input" /></label>
          <label><span className="label">Support email</span><input name="supportEmail" defaultValue={p.supportEmail} className="input" /></label>
        </section>
        <section className="card grid gap-3 p-5 md:grid-cols-[1fr_1fr_140px_auto] md:items-end">
          <label><span className="label">Add a plan: id</span><input name="newId" placeholder="enterprise" className="input" /></label>
          <label><span className="label">Name</span><input name="newName" placeholder="Enterprise" className="input" /></label>
          <label><span className="label">Price</span><input name="newPrice" type="number" className="input" /></label>
          <span className="text-[12.5px] text-muted">New plans start hidden; tick &quot;On sale&quot; after saving.</span>
        </section>
        <button className="btn-primary">Save plans</button>
      </form>
    </>
  );
}
