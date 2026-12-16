'use client';
import { useState } from 'react';

// Rows of inputs for lists in settings (services, extras, time spots, areas...).
// The whole list is posted as JSON in one hidden field; the server action validates it.

export interface Col {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'checkbox' | 'time' | 'select' | 'multi' | 'textarea' | 'color';
  options?: { value: string; label: string }[];
  width?: string;
  step?: string;
  placeholder?: string;
}
type Row = Record<string, unknown>;

export function ListEditor({ name, columns, initial, blank, addLabel = 'Add row', minRows = 0, layout = 'table' }: { name: string; columns: Col[]; initial: Row[]; blank: Row; addLabel?: string; minRows?: number; layout?: 'table' | 'cards' }) {
  const [rows, setRows] = useState<Row[]>(initial);
  const set = (i: number, k: string, v: unknown) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const move = (i: number, d: number) => setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j], n[i]]; return n; });

  const field = (row: Row, i: number, c: Col) => {
    const v = row[c.key];
    const common = 'input px-2 py-1.5 text-[13.5px]';
    if (c.type === 'checkbox') return <input type="checkbox" checked={!!v} onChange={(e) => set(i, c.key, e.target.checked)} className="mt-2.5" />;
    if (c.type === 'select') return <select value={String(v ?? '')} onChange={(e) => set(i, c.key, e.target.value)} className={common}>{c.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
    if (c.type === 'multi') return (
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1.5">{c.options!.map((o) => {
        const list = (v as string[]) ?? [];
        return <label key={o.value} className="flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={list.includes(o.value)} onChange={(e) => set(i, c.key, e.target.checked ? [...list, o.value] : list.filter((x) => x !== o.value))} />{o.label}</label>;
      })}</div>);
    if (c.type === 'textarea') return <textarea value={String(v ?? '')} rows={layout === 'cards' ? 3 : 2} onChange={(e) => set(i, c.key, e.target.value)} className={common} placeholder={c.placeholder} />;
    return <input type={c.type ?? 'text'} step={c.step} value={v === undefined || v === null ? '' : String(v)} placeholder={c.placeholder}
      onChange={(e) => set(i, c.key, c.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} className={c.type === 'color' ? `${common} h-9 p-1` : common} />;
  };
  const controls = (i: number) => <>
    <button type="button" onClick={() => move(i, -1)} className="px-1.5 py-1 text-muted hover:text-ink" aria-label="Move up">↑</button>
    <button type="button" onClick={() => move(i, 1)} className="px-1.5 py-1 text-muted hover:text-ink" aria-label="Move down">↓</button>
    <button type="button" disabled={rows.length <= minRows} onClick={() => setRows((r) => r.filter((_, j) => j !== i))} className="px-1.5 py-1 text-red-600 hover:text-red-800 disabled:opacity-30" aria-label="Remove">✕</button>
  </>;

  if (layout === 'cards') return (
    <div>
      <input type="hidden" name={name} value={JSON.stringify(rows)} />
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="rounded-lg border border-line p-3">
            <div className="mb-1 flex justify-end">{controls(i)}</div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {columns.map((c) => (
                <label key={c.key} className={`block ${c.type === 'multi' || c.type === 'textarea' ? 'sm:col-span-3 lg:col-span-3' : c.width === 'wide' ? 'sm:col-span-2' : ''}`}>
                  <span className="label">{c.label}</span>{field(row, i, c)}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setRows((r) => [...r, structuredClone(blank)])} className="btn-ghost btn-sm mt-3">+ {addLabel}</button>
    </div>
  );

  return (
    <div className="overflow-x-auto">
      <input type="hidden" name={name} value={JSON.stringify(rows)} />
      <table className="w-full min-w-[640px] text-[13.5px]">
        <thead><tr>{columns.map((c) => <th key={c.key} className="px-1.5 pb-1.5 text-left text-[12px] font-semibold text-muted" style={{ width: c.width }}>{c.label}</th>)}<th className="w-24" /></tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="align-top">
              {columns.map((c) => <td key={c.key} className="px-1.5 py-1">{field(row, i, c)}</td>)}
              <td className="whitespace-nowrap px-1 py-1 text-right">{controls(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => setRows((r) => [...r, structuredClone(blank)])} className="btn-ghost btn-sm mt-2">+ {addLabel}</button>
    </div>
  );
}
