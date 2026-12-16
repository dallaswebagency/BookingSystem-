import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { PageHeader, Empty } from '@/components/ui';
import { requireSuper } from '@/lib/super';

export const metadata = { title: 'Activity' };

export default async function SuperActivity() {
  const sa = await requireSuper();
  const db = await getDb();
  const all = await db.select({ id: schema.companies.id, name: schema.companies.name, agencyId: schema.companies.agencyId }).from(schema.companies);
  const companies = new Map(all.map((c) => [c.id, c.name]));
  const team = sa.agencyId ? new Set((await db.select().from(schema.superAdmins)).filter((a) => a.agencyId === sa.agencyId).map((a) => a.id)) : null;
  const mine = sa.agencyId ? new Set(all.filter((c) => c.agencyId === sa.agencyId).map((c) => c.id)) : null;
  const rows = (await db.select().from(schema.superAudit).orderBy(desc(schema.superAudit.createdAt)).limit(500)).filter((r) => !team || (r.superAdminId && team.has(r.superAdminId)) || (r.companyId && mine!.has(r.companyId))).slice(0, 300);
  return (
    <>
      <PageHeader title="Activity" sub="Everything platform admins did: logins, companies opened, suspended or created." />
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>Nothing yet.</Empty> : (
          <table className="table"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Company</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{r.createdAt.toLocaleString()}</td><td>{r.actorName}</td><td>{r.action}{Object.keys(r.details).length > 0 && <div className="text-[12.5px] text-muted">{Object.entries(r.details).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}</div>}</td>
              <td>{r.companyId ? <Link href={`/super/companies/${r.companyId}`} className="text-brand-700 hover:underline">{companies.get(r.companyId) ?? r.companyId}</Link> : ''}</td></tr>)}</tbody></table>
        )}
      </div>
    </>
  );
}
