import Link from 'next/link';
import type { Company, User } from '@/db/schema';
import type { BookingRow } from '@/lib/queries';
import { addDays, time12, weekdayOf } from '@/lib/format';
import { fullName } from '@/lib/auth';

export type View = 'month' | 'week' | 'day' | 'list';

export function rangeFor(view: View, date: string) {
  if (view === 'day') return { from: date, to: date };
  if (view === 'week' || view === 'list') { const from = addDays(date, -weekdayOf(date)); return { from, to: addDays(from, view === 'list' ? 13 : 6) }; }
  const first = `${date.slice(0, 7)}-01`;
  const from = addDays(first, -weekdayOf(first));
  return { from, to: addDays(from, 41) };
}

function shift(view: View, date: string, dir: number) {
  if (view === 'day') return addDays(date, dir);
  if (view === 'week') return addDays(date, 7 * dir);
  if (view === 'list') return addDays(date, 14 * dir);
  const [y, m] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + dir, 1));
  return t.toISOString().slice(0, 10);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PALETTE = ['#0f766e', '#2563eb', '#7c3aed', '#c2410c', '#0891b2', '#4d7c0f', '#be185d', '#a16207'];
export const providerColor = (p: User | null) => (p ? p.profile.color || PALETTE[p.id % PALETTE.length] : '#db2777');

function Chip({ row, company }: { row: BookingRow; company: Company }) {
  const w = company.config.schedule.windows.find((x) => x.id === row.b.windowId);
  const done = row.b.status === 'completed';
  return (
    <Link href={`/admin/bookings/${row.b.id}`} title={`${fullName(row.c)} ${w ? time12(w.start) : ''} ${row.p ? fullName(row.p) : 'Unassigned'}`}
      className={`mb-1 block truncate rounded-md px-1.5 py-0.5 text-[12px] font-medium text-white ${done ? 'opacity-60' : ''}`} style={{ background: providerColor(row.p) }}>
      {w ? time12(w.start).replace(':00', '') : ''} {fullName(row.c)}
    </Link>
  );
}

export function Calendar({ company, view, date, today, rows, providers, base, selected }: {
  company: Company; view: View; date: string; today: string; rows: BookingRow[]; providers: User[]; base: string; selected: string[];
}) {
  const { from } = rangeFor(view, date);
  const q = (v: View, d: string) => `${base}?view=${v}&date=${d}${selected.length ? `&p=${selected.join(',')}` : ''}`;
  const byDate = new Map<string, BookingRow[]>();
  for (const r of rows) byDate.set(r.b.date, [...(byDate.get(r.b.date) ?? []), r]);
  const label = view === 'month'
    ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : view === 'day' ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
      : `Week of ${new Date(from + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;

  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <div className="card min-w-0 flex-1 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Link className="btn-ghost btn-sm" href={q(view, shift(view, date, -1))} aria-label="Previous">&lsaquo;</Link>
            <Link className="btn-ghost btn-sm" href={q(view, today)}>Today</Link>
            <Link className="btn-ghost btn-sm" href={q(view, shift(view, date, 1))} aria-label="Next">&rsaquo;</Link>
            <span className="ml-2 font-semibold">{label}</span>
          </div>
          <div className="flex rounded-lg border border-line p-0.5">
            {(['month', 'week', 'day', 'list'] as View[]).map((v) => (
              <Link key={v} href={q(v, date)} className={`rounded-md px-3 py-1 text-[13px] capitalize ${v === view ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}>{v}</Link>
            ))}
          </div>
        </div>

        {view === 'month' && (
          <div className="grid grid-cols-7 text-[12px]">
            {DAYS.map((d) => <div key={d} className="border-b border-line bg-canvas/60 px-2 py-1.5 font-semibold text-muted">{d}</div>)}
            {Array.from({ length: 42 }, (_, i) => {
              const d = addDays(from, i);
              const inMonth = d.slice(0, 7) === date.slice(0, 7);
              const items = byDate.get(d) ?? [];
              return (
                <div key={d} className={`relative min-h-[60px] border-b border-r border-line p-1.5 sm:min-h-[104px] ${inMonth ? '' : 'bg-canvas/50'} ${d === today ? 'bg-brand-50' : ''}`}>
                  <Link href={q('day', d)} className={`mb-1 inline-block rounded px-1 text-[12px] ${d === today ? 'bg-brand-600 font-semibold text-white' : inMonth ? 'text-ink' : 'text-muted'}`}>{Number(d.slice(8))}</Link>
                  <div className="hidden sm:block">
                    {items.slice(0, 4).map((r) => <Chip key={r.b.id} row={r} company={company} />)}
                    {items.length > 4 && <Link href={q('day', d)} className="text-[12px] text-brand-700">+{items.length - 4} more</Link>}
                  </div>
                  {/* Phone: coloured dots, tap the day to see its jobs. */}
                  <Link href={q('day', d)} className="absolute inset-0 sm:hidden" aria-label={`${items.length} jobs on ${d}`}>
                    {items.length > 0 && <span className="absolute inset-x-1 bottom-1.5 flex flex-wrap items-center justify-center gap-0.5">
                      {items.slice(0, 3).map((r) => <span key={r.b.id} className="size-1.5 rounded-full" style={{ background: providerColor(r.p) }} />)}
                      {items.length > 3 && <span className="text-[10px] font-semibold leading-none text-muted">+{items.length - 3}</span>}
                    </span>}
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {view === 'week' && (
          <div className="grid grid-cols-1 sm:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(from, i);
              return (
                <div key={d} className={`min-h-[320px] border-b border-r border-line p-2 ${d === today ? 'bg-brand-50' : ''}`}>
                  <Link href={q('day', d)} className="mb-2 block text-[12px] font-semibold text-muted">{DAYS[i]} {Number(d.slice(8))}</Link>
                  {(byDate.get(d) ?? []).map((r) => <Chip key={r.b.id} row={r} company={company} />)}
                </div>
              );
            })}
          </div>
        )}

        {view === 'day' && (() => {
          const cols: (User | null)[] = [null, ...providers.filter((p) => !selected.length || selected.includes(String(p.id)))];
          const items = byDate.get(date) ?? [];
          return (
            <div className="overflow-x-auto">
              <table className="table min-w-[600px]">
                <thead><tr><th className="w-28">Arrival</th>{cols.map((p) => <th key={p?.id ?? 0}>{p ? fullName(p) : 'Unassigned'}</th>)}</tr></thead>
                <tbody>
                  {company.config.schedule.windows.map((w) => (
                    <tr key={w.id}>
                      <td className="whitespace-nowrap text-muted">{time12(w.start)}</td>
                      {cols.map((p) => (
                        <td key={p?.id ?? 0}>{items.filter((r) => r.b.windowId === w.id && (r.b.providerId ?? null) === (p?.id ?? null)).map((r) => <Chip key={r.b.id} row={r} company={company} />)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}

        {view === 'list' && (
          <div className="divide-y divide-line">
            {Array.from({ length: 14 }, (_, i) => addDays(from, i)).filter((d) => byDate.has(d)).map((d) => (
              <div key={d} className="px-4 py-3">
                <div className="mb-2 text-[13px] font-semibold text-muted">{new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })}</div>
                {byDate.get(d)!.map((r) => {
                  const w = company.config.schedule.windows.find((x) => x.id === r.b.windowId);
                  return (
                    <Link key={r.b.id} href={`/admin/bookings/${r.b.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-canvas">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: providerColor(r.p) }} />
                      <span className="w-20 text-muted">{w ? time12(w.start) : ''}</span>
                      <span className="flex-1 font-medium">{fullName(r.c)}</span>
                      <span className="hidden text-muted sm:block">{r.b.address.city}</span>
                      <span className="w-32 text-right text-muted">{r.p ? fullName(r.p) : 'Unassigned'}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
            {!rows.length && <div className="px-4 py-10 text-center text-muted">No bookings in these two weeks.</div>}
          </div>
        )}
      </div>

      <form className="card h-fit w-full shrink-0 p-4 xl:w-64" action={base}>
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="date" value={date} />
        <div className="mb-2 font-semibold">Providers</div>
        <label className="flex items-center gap-2 py-1"><input type="checkbox" name="p" value="none" defaultChecked={selected.includes('none')} /> <span className="h-2.5 w-2.5 rounded-full bg-pink-600" /> Unassigned</label>
        {providers.map((p) => (
          <label key={p.id} className="flex items-center gap-2 py-1">
            <input type="checkbox" name="p" value={p.id} defaultChecked={selected.includes(String(p.id))} />
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: providerColor(p) }} /> {fullName(p)}
          </label>
        ))}
        {!providers.length && <p className="text-[13px] text-muted">No providers yet. <Link className="text-brand-700 underline" href="/admin/providers/new">Add one</Link></p>}
        <button className="btn-ghost btn-sm mt-3 w-full">Filter</button>
      </form>
    </div>
  );
}
