import { redirect } from 'next/navigation';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { readChoiceIds } from '@/lib/portal-choice';
import { chooseCompanyAction } from '@/app/account-actions';

export const metadata = { title: 'Choose a company' };

// Shown after login when the same email and password work at more than one company. Neutral on purpose:
// no company's branding, and each company's bookings still open in that company's own portal.
export default async function Choose({ params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key;
  const ids = await readChoiceIds();
  if (ids.length < 2) redirect(`/portal/${key}`);
  const db = await getDb();
  const rows = await db.select({ id: schema.users.id, companyName: schema.companies.name, companyKey: schema.companies.key, logo: sql<string | null>`${schema.companies.config}->'company'->>'logo'` })
    .from(schema.users).innerJoin(schema.companies, eq(schema.companies.id, schema.users.companyId)).where(inArray(schema.users.id, ids));
  const today = new Date().toISOString().slice(0, 10);
  const counts = await db.select({ customerId: schema.bookings.customerId, n: sql<number>`count(*)::int` }).from(schema.bookings)
    .where(and(inArray(schema.bookings.customerId, ids), inArray(schema.bookings.status, ['scheduled', 'pending_payment']), gte(schema.bookings.date, today)))
    .groupBy(schema.bookings.customerId);
  const upcoming = new Map(counts.map((c) => [c.customerId, Number(c.n)]));
  const ordered = [...rows].sort((a, b) => (a.companyKey === key ? -1 : b.companyKey === key ? 1 : a.companyName.localeCompare(b.companyName)));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-md">
        <h1 className="text-xl font-semibold text-slate-900">Choose a company</h1>
        <p className="mt-1 text-slate-600">You have bookings with more than one cleaning company. Pick one to see its bookings.</p>
        <ul className="mt-6 space-y-3">
          {ordered.map((r) => {
            const n = upcoming.get(r.id) ?? 0;
            return (
              <li key={r.id}>
                <form action={chooseCompanyAction}>
                  <input type="hidden" name="user" value={r.id} /><input type="hidden" name="key" value={key} />
                  <button className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-slate-400">
                    <span className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 px-1.5 text-sm font-semibold text-slate-600">
                      {r.logo ? <img src={r.logo} alt="" className="max-h-8 w-full object-contain" /> : r.companyName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{r.companyName}</span>
                      <span className="block text-sm text-slate-500">{n ? `${n} upcoming ${n === 1 ? 'clean' : 'cleans'}` : 'No upcoming cleans'}</span>
                    </span>
                    <span aria-hidden className="text-slate-400">&rsaquo;</span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-center text-sm text-slate-500">Each company only sees its own bookings with you.</p>
      </div>
    </main>
  );
}
