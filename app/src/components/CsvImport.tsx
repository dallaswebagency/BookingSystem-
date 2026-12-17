'use client';
import { useMemo, useState } from 'react';

/** Our fields, and the column names other booking tools use for them in their exports. */
const FIELDS: { key: string; label: string; aliases: string[] }[] = [
  { key: 'firstName', label: 'First name', aliases: ['first name', 'firstname', 'first', 'given name', 'customer first name', 'client first name'] },
  { key: 'lastName', label: 'Last name', aliases: ['last name', 'lastname', 'last', 'surname', 'family name', 'customer last name', 'client last name'] },
  { key: 'fullName', label: 'Full name (split into first and last)', aliases: ['name', 'full name', 'customer name', 'client name', 'customer', 'client', 'contact name'] },
  { key: 'email', label: 'Email', aliases: ['email', 'email address', 'e-mail', 'customer email', 'client email', 'primary email'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'phone number', 'mobile', 'mobile phone', 'cell', 'cell phone', 'primary phone', 'telephone', 'phone 1', 'main phone'] },
  { key: 'line1', label: 'Street address', aliases: ['address', 'street', 'street address', 'address 1', 'address line 1', 'address1', 'service address', 'billing street 1', 'street 1'] },
  { key: 'unit', label: 'Unit or suite', aliases: ['apt', 'unit', 'suite', 'apartment', 'address 2', 'address line 2', 'address2', 'street 2', 'billing street 2'] },
  { key: 'city', label: 'City', aliases: ['city', 'town', 'billing city', 'service city'] },
  { key: 'postalCode', label: 'Postal or zip code', aliases: ['zip', 'zip code', 'zipcode', 'postal', 'postal code', 'postcode', 'billing zip', 'billing postal code'] },
  { key: 'frequency', label: 'Cleaning frequency', aliases: ['frequency', 'recurring', 'service frequency', 'plan', 'recurrence', 'booking frequency'] },
  { key: 'nextDate', label: 'Next clean date', aliases: ['next booking', 'next clean', 'next service', 'next appointment', 'next visit', 'next date', 'next booking date'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'comments', 'customer notes', 'private notes', 'internal notes', 'special instructions'] },
  { key: 'tags', label: 'Tags', aliases: ['tags', 'labels', 'tag'] },
];

/** RFC 4180 style: quoted fields, doubled quotes, commas and newlines inside quotes. Also handles ; and tab files. */
function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '');
  const firstLine = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const norm = (h: string) => h.toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function CsvImport({ action }: { action: (fd: FormData) => void }) {
  const [file, setFile] = useState('');
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Record<string, number>>({});
  const [err, setErr] = useState('');
  const [source, setSource] = useState('');
  const head = rows[0] ?? [];
  const body = rows.slice(1);

  const load = async (f?: File) => {
    setErr('');
    if (!f) return;
    if (f.size > 8_000_000) return setErr('That file is over 8 MB. Split it into smaller files.');
    const r = parseCsv(await f.text());
    if (r.length < 2) return setErr('No rows found. Export your customers as a CSV file and try again.');
    const m: Record<string, number> = {};
    r[0].forEach((h, i) => { const n = norm(h); const fld = FIELDS.find((x) => x.aliases.includes(n)); if (fld && m[fld.key] === undefined) m[fld.key] = i; });
    if (m.firstName !== undefined || m.lastName !== undefined) delete m.fullName;
    const hs = r[0].map(norm).join('|');
    setSource(/launch ?27/.test(hs) ? 'Launch27' : /jobber|client name/.test(hs) ? 'Jobber' : /koala|bk /.test(hs) ? 'BookingKoala' : '');
    setFile(f.name); setRows(r); setMap(m);
  };

  const mapped = useMemo(() => body.map((r) => {
    const g = (k: string) => (map[k] === undefined ? '' : String(r[map[k]] ?? '').trim());
    let first = g('firstName'), last = g('lastName');
    if (!first && !last && g('fullName')) {
      const full = g('fullName');
      // "Lee, Ann" is last name first.
      if (full.includes(',')) { const [l, f] = full.split(',', 2).map((x) => x.trim()); first = f ?? ''; last = l ?? ''; }
      else { const p = full.split(/\s+/); first = p.shift() ?? ''; last = p.join(' '); }
    }
    return { firstName: first, lastName: last, email: g('email').toLowerCase(), phone: g('phone'), line1: g('line1'), unit: g('unit'), city: g('city'), postalCode: g('postalCode'), frequency: g('frequency'), nextDate: g('nextDate'), notes: g('notes'), tags: g('tags') };
  }), [body, map]);
  const valid = mapped.filter((m) => EMAIL.test(m.email));
  const dupes = valid.length - new Set(valid.map((m) => m.email)).size;

  if (!rows.length) return (
    <div className="card p-6">
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-canvas px-6 py-12 text-center hover:border-brand-300">
        <b className="text-[16px]">Choose a CSV file</b>
        <span className="max-w-md text-[13.5px] text-muted">Export your customers from BookingKoala, Jobber, Launch27 or a spreadsheet as CSV. We match the columns for you.</span>
        <span className="btn-primary btn-sm mt-2">Choose file</span>
        <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => load(e.target.files?.[0])} />
      </label>
      {err && <p className="mt-3 text-[13.5px] text-red-600">{err}</p>}
    </div>
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="rows" value={JSON.stringify(valid)} />
      <input type="hidden" name="source" value={source || 'CSV'} />
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><b className="block">{file}</b><span className="text-[13.5px] text-muted">{body.length} rows{source ? `, looks like a ${source} export` : ''}</span></div>
          <button type="button" className="btn-ghost btn-sm" onClick={() => { setRows([]); setFile(''); }}>Choose another file</button>
        </div>
      </div>
      <div className="card p-5">
        <h2 className="text-[16px] font-bold">Match your columns</h2>
        <p className="mb-4 text-[13.5px] text-muted">We matched what we could. Check each one, or choose &quot;Don&apos;t import&quot;.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <label key={f.key} className="block"><span className="label">{f.label}{f.key === 'email' ? ' (needed)' : ''}</span>
              <select className="input" value={map[f.key] ?? ''} onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value === '') delete n[f.key]; else n[f.key] = Number(e.target.value); return n; })}>
                <option value="">Don&apos;t import</option>
                {head.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>
      <div className="card overflow-x-auto p-0">
        <div className="border-b border-line px-5 py-3"><b>Preview</b> <span className="text-[13.5px] text-muted">first 5 customers</span></div>
        <table className="table min-w-[720px]">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Address</th><th>Frequency</th></tr></thead>
          <tbody>{mapped.slice(0, 5).map((m, i) => (
            <tr key={i} className={EMAIL.test(m.email) ? '' : 'opacity-50'}>
              <td>{`${m.firstName} ${m.lastName}`.trim() || '-'}</td><td>{m.email || <span className="text-red-600">No email</span>}</td><td>{m.phone || '-'}</td>
              <td>{[m.line1, m.unit, m.city, m.postalCode].filter(Boolean).join(', ') || '-'}</td><td>{m.frequency || '-'}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-4">
        <span className="text-[14px]"><b>{valid.length - dupes}</b> customer{valid.length - dupes === 1 ? '' : 's'} ready to import.{mapped.length - valid.length > 0 && <> {mapped.length - valid.length} row{mapped.length - valid.length === 1 ? ' has' : 's have'} no valid email and will be skipped.</>}{dupes > 0 && <> {dupes} repeated email{dupes === 1 ? ' is' : 's are'} merged.</>} Customers who already exist are left as they are.</span>
        <button className="btn-primary" disabled={!valid.length || map.email === undefined}>Import {valid.length - dupes} customers</button>
      </div>
    </form>
  );
}
