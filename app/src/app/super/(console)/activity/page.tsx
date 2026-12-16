import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { PageHeader, Empty } from '@/components/ui';

export const metadata = { title: 'Activity' };

export default async function SuperActivity() {
  const db = await getDb();
  const rows = await db.select().from(schema.superAudit).orderBy(desc(schema.superAudit.createdAt)).limit(300);
  const companies = new Map((await db.select({ id: schema.companies.id, name: schema.companies.name }).from(schema.companies)).map((c) => [c.id, c.name]));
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
