import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireSuper } from '@/lib/super';
import { PageHeader, Flash } from '@/components/ui';
import { one, type SP } from '@/lib/params';
import { addSuperAdminAction, removeSuperAdminAction } from '../../actions';

export const metadata = { title: 'Super admins' };

export default async function SuperAdmins({ searchParams }: { searchParams: SP }) {
  const me = await requireSuper();
  const sp = await searchParams;
  const db = await getDb();
  const admins = (await db.select().from(schema.superAdmins).orderBy(desc(schema.superAdmins.active), schema.superAdmins.id)).filter((a) => !me.agencyId || a.agencyId === me.agencyId);
  const agencies = me.agencyId ? [] : await db.select().from(schema.agencies);
  const link = one(sp.link);
  return (
    <>
      <Flash msg={one(sp.msg) || undefined} error={one(sp.error) || undefined} />
      {link && <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-[13.5px]"><b>Link to send:</b> <input readOnly value={link} className="input mt-1 font-mono text-[12.5px]" /></div>}
      <PageHeader title="Admins" sub="People who can see and manage every company. Keep this list short." />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="card overflow-hidden">
          <table className="table"><thead><tr><th>Name</th><th>Email</th><th>Team</th><th>Last login</th><th /></tr></thead>
            <tbody>{admins.map((a) => (
              <tr key={a.id} className={a.active ? '' : 'opacity-50'}>
                <td>{a.name || '-'}{a.id === me.id && <span className="pill ml-2 bg-brand-50 text-brand-700">You</span>}</td>
                <td>{a.email}{!a.passwordHash && a.active && <span className="block text-[12.5px] text-amber-700">Invited, no password yet</span>}{!a.active && <span className="block text-[12.5px] text-muted">Removed</span>}</td>
                <td>{a.agencyId ? (agencies.find((x) => x.id === a.agencyId)?.name ?? 'Agency') : 'Platform'}</td>
                <td>{a.lastLoginAt ? a.lastLoginAt.toLocaleString() : 'Never'}</td>
                <td className="text-right">{a.active && a.id !== me.id && <form action={removeSuperAdminAction}><input type="hidden" name="id" value={a.id} /><button className="btn-danger btn-sm">Remove</button></form>}</td>
              </tr>
            ))}</tbody></table>
        </div>
        <form action={addSuperAdminAction} className="card h-fit space-y-3 p-5">
          <h2 className="text-[16px] font-semibold">Add a super admin</h2>
          <label className="block"><span className="label">Name</span><input name="name" className="input" /></label>
          <label className="block"><span className="label">Email</span><input name="email" type="email" className="input" required /></label>
          {agencies.length > 0 && <label className="block"><span className="label">Team</span><select name="agencyId" className="input"><option value="">Platform (sees everything)</option>{agencies.map((a) => <option key={a.id} value={a.id}>{a.name} (only their clients)</option>)}</select></label>}
          <button className="btn-primary">Add and get their link</button>
        </form>
      </div>
    </>
  );
}
