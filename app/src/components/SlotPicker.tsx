'use client';
import { useEffect, useState } from 'react';

interface Win { id: string; start: string; end: string; spotsLeft: number; available: boolean }
interface Day { date: string; available: boolean; windows: Win[] }
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };

/** Calendar + arrival times from the public availability API. Writes the choice into hidden date/windowId inputs. */
export function SlotPicker({ companyKey, initialMonth, current }: { companyKey: string; initialMonth: string; current?: { date: string; windowId: string } }) {
  const [month, setMonth] = useState(initialMonth);
  const [days, setDays] = useState<Day[] | null>(null);
  const [date, setDate] = useState(current?.date ?? '');
  const [win, setWin] = useState(current?.windowId ?? '');
  useEffect(() => {
    setDays(null);
    fetch(`/api/v1/companies/${companyKey}/availability?month=${month}`).then((r) => r.json()).then((d) => setDays(d.days ?? [])).catch(() => setDays([]));
  }, [companyKey, month]);
  const [y, m] = month.split('-').map(Number);
  const shift = (d: number) => { const n = new Date(Date.UTC(y, m - 1 + d, 1)); setMonth(`${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, '0')}`); };
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const day = days?.find((d) => d.date === date);
  return (
    <div>
      <input type="hidden" name="date" value={date} /><input type="hidden" name="windowId" value={win} />
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="btn-ghost btn-sm" onClick={() => shift(-1)} disabled={month <= initialMonth}>‹</button>
        <b>{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button type="button" className="btn-ghost btn-sm" onClick={() => shift(1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[13px]">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="py-1 text-muted">{d}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
        {!days ? <span className="col-span-7 py-6 text-muted">Loading...</span> : days.map((d) => (
          <button key={d.date} type="button" disabled={!d.available} onClick={() => { setDate(d.date); setWin(''); }}
            className={`h-10 rounded-lg font-medium ${d.date === date ? 'bg-brand-600 text-white' : d.available ? 'bg-brand-50 hover:bg-brand-100' : 'text-zinc-300'}`}>{Number(d.date.slice(8))}</button>
        ))}
      </div>
      {day && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{day.windows.map((w) => (
        <button key={w.id} type="button" disabled={!w.available} onClick={() => setWin(w.id)} className={`rounded-lg border px-2 py-2 text-[13.5px] ${win === w.id ? 'border-brand-600 bg-brand-50 font-semibold' : 'border-line'} disabled:opacity-40`}>{t12(w.start)} to {t12(w.end)}</button>
      ))}</div>}
    </div>
  );
}
