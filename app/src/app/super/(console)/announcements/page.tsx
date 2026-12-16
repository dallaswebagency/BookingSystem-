import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireSuper } from '@/lib/super';
import { platformSettings } from '@/lib/platform';
import { PageHeader, Flash, Empty } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { createAnnouncementAction, toggleAnnouncementAction } from '../../platform-actions';

export const metadata = { title: 'Announcements' };

export default async function Announcements({ searchParams }: { searchParams: SP }) {
  const sa = await requireSuper();
  const sp = await searchParams;
  const db = await getDb();
  const rows = sa.agencyId
    ? await db.select().from(schema.announcements).where(eq(schema.announcements.agencyId, sa.agencyId)).orderBy(desc(schema.announcements.createdAt))
    : await db.select().from(schema.announcements).orderBy(desc(schema.announcements.createdAt));
  const p = await platformSettings();
  const agencies = sa.agencyId ? [] : await db.select().from(schema.agencies);
  const audLabel = (a: string) => a === 'all' ? 'Everyone' : a === 'trial' ? 'Free trials' : a === 'paying' ? 'Paying companies' : a.startsWith('plan:') ? `${p.plans.find((x) => x.id === a.slice(5))?.name ?? a} plan` : a.startsWith('agency:') ? (agencies.find((x) => x.id === Number(a.slice(7)))?.name ?? 'Agency clients') : a;
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      <PageHeader title="Announcements" sub="Write once: it shows as a banner at the top of every matching company dashboard, and can go out by email to owners." />
      <div className="grid gap-5 lg:grid-cols-[1fr_400px]">
        <div className="card overflow-hidden">
          {rows.length === 0 ? <Empty>Nothing posted yet.</Empty> : (
            <ul className="divide-y divide-line">{rows.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0"><b>{a.title}</b> <span className={`pill ml-1 ${a.active ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-600'}`}>{a.active ? 'Showing' : 'Hidden'}</span>
                  {a.body && <p className="mt-0.5 whitespace-pre-line text-[14px] text-muted">{a.body}</p>}
                  <p className="mt-1 text-[12.5px] text-muted">{audLabel(a.audience)} · {a.createdAt.toLocaleDateString()} by {a.createdBy}{a.emailedAt ? ' · emailed' : ''}{a.endsAt ? ` · until ${a.endsAt.toLocaleDateString()}` : ''}</p></div>
                <form action={toggleAnnouncementAction}><input type="hidden" name="id" value={a.id} /><button className="btn-ghost btn-sm">{a.active ? 'Hide' : 'Show'}</button></form>
              </li>))}</ul>
          )}
        </div>
        <form action={createAnnouncementAction} className="card h-fit space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">New announcement</h2>
          <label className="block"><span className="label">Title</span><input name="title" className="input" required placeholder="New: Email design is live" /></label>
          <label className="block"><span className="label">Message</span><textarea name="body" rows={3} className="input" placeholder="Make every email look like your brand. Find it in Settings > Email design." /></label>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">Link</span><input name="linkUrl" className="input" placeholder="/admin/settings/emails" /></label>
            <label><span className="label">Link text</span><input name="linkLabel" className="input" placeholder="Try it" /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">Style</span><select name="level" className="input"><option value="info">Blue (news)</option><option value="success">Green (good news)</option><option value="warning">Amber (important)</option></select></label>
            <label><span className="label">Show for</span><select name="days" className="input" defaultValue="14"><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option><option value="0">Until hidden</option></select></label>
          </div>
          {!sa.agencyId && <label className="block"><span className="label">Who sees it</span><select name="audience" className="input">
            <option value="all">Everyone</option><option value="trial">Free trials only</option><option value="paying">Paying companies</option>
            {p.plans.map((x) => <option key={x.id} value={`plan:${x.id}`}>{x.name} plan</option>)}
            {agencies.map((a) => <option key={a.id} value={`agency:${a.id}`}>{a.name} clients</option>)}
          </select></label>}
          <label className="flex items-center gap-2"><input type="checkbox" name="email" /> Also email it to every matching owner</label>
          <button className="btn-primary">Post</button>
        </form>
      </div>
    </>
  );
}
