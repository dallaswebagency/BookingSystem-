import Link from 'next/link';
import { and, eq, ilike, or, sql } from 'drizzle-orm';
import { requireAdmin, fullName } from '@/lib/auth';
import { getDb, schema } from '@/db';
import { listBookings, searchWhere } from '@/lib/queries';
import { PageHeader, StatusPill, Empty } from '@/components/ui';
import { formatDate, moneyFor } from '@/lib/format';
import { one, type SP } from '@/lib/params';

export const metadata = { title: 'Search' };

export default async function Search({ searchParams }: { searchParams: SP }) {
  const { company, settings } = await requireAdmin();
  const q = one((await searchParams).q).trim();
  const fmt = moneyFor(company.config);
  const db = await getDb();
  const like = `%${q}%`;
  const u = schema.users;
  const people = q ? await db.select().from(u).where(and(eq(u.companyId, company.id), sql`${u.role} in ('customer','provider')`, or(ilike(u.firstName, like), ilike(u.lastName, like), ilike(u.email, like), ilike(u.phone, like), ilike(sql`${u.firstName} || ' ' || ${u.lastName}`, like), ilike(sql`${u.address}->>'line1'`, like)))).limit(30) : [];
  const s = searchWhere(q);
  const bookings = s ? await listBookings(company.id, [s], 'desc', 50) : [];
  return (
    <>
      <PageHeader title={q ? `Results for "${q}"` : 'Search'} sub="Customers, providers and bookings by name, email, phone, reference or address." />
      <form className="mb-5 flex max-w-xl gap-2"><input name="q" defaultValue={q} className="input" autoFocus /><button className="btn-primary">Search</button></form>
      {q && <div className="grid gap-5 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">People ({people.length})</h2>
          {people.length === 0 ? <Empty>No matching people.</Empty> : <ul>{people.map((p) => (
            <li key={p.id} className="border-b border-line px-4 py-2.5 last:border-0">
              <Link href={`/admin/${p.role === 'provider' ? 'providers' : 'customers'}/${p.id}`} className="font-medium text-brand-700 hover:underline">{fullName(p)}</Link>
              <span className="ml-2 pill bg-canvas capitalize">{p.role}</span>
              <div className="text-muted">{[p.email, p.phone, p.address?.line1].filter(Boolean).join(' · ')}</div>
            </li>))}</ul>}
        </div>
        <div className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Bookings ({bookings.length})</h2>
          {bookings.length === 0 ? <Empty>No matching bookings.</Empty> : <ul>{bookings.map(({ b, c }) => (
            <li key={b.id} className="flex items-start justify-between gap-3 border-b border-line px-4 py-2.5 last:border-0">
              <div><Link href={`/admin/bookings/${b.id}`} className="font-medium text-brand-700 hover:underline">#{b.reference} · {formatDate(b.date, settings.general.dateFormat)}</Link><div className="text-muted">{fullName(c)} · {b.address.line1}</div></div>
              <div className="text-right"><StatusPill status={b.status} unassigned={!b.providerId} /><div className="mt-1">{fmt(b.totalCents)}</div></div>
            </li>))}</ul>}
        </div>
      </div>}
    </>
  );
}
