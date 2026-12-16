'use client';
import { useEffect, useState } from 'react';

// Staff app helpers: registers the offline service worker, shows when the phone is offline, sends anything
// tapped while offline once the connection is back, and offers push alerts and "install app".

const qKey = (k: string) => `cb-pro-queue-${k}`;
export type QueuedAction = { id: string; type: 'start' | 'finish' | 'onmyway' | 'late' | 'tick'; bookingId: number; at: string; fields: Record<string, string> };
export const readQueue = (k: string): QueuedAction[] => { try { return JSON.parse(localStorage.getItem(qKey(k)) || '[]'); } catch { return []; } };
export const writeQueue = (k: string, q: QueuedAction[]) => { try { localStorage.setItem(qKey(k), JSON.stringify(q)); window.dispatchEvent(new Event('cb-queue')); } catch { /* storage full or blocked */ } };

const b64ToBytes = (b64: string) => { const p = '='.repeat((4 - (b64.length % 4)) % 4); const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };

export function ProApp({ k }: { k: string }) {
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [push, setPush] = useState<'unsupported' | 'off' | 'on' | 'blocked' | 'busy'>('unsupported');
  const [install, setInstall] = useState<{ prompt: () => Promise<void> } | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setOnline(navigator.onLine);
    setQueued(readQueue(k).length);
    const on = () => { setOnline(true); void flush(); }, off = () => setOnline(false), q = () => setQueued(readQueue(k).length);
    window.addEventListener('online', on); window.addEventListener('offline', off); window.addEventListener('cb-queue', q);
    const bip = (e: Event) => { e.preventDefault(); setInstall(e as unknown as { prompt: () => Promise<void> }); };
    window.addEventListener('beforeinstallprompt', bip);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/pro-sw.js', { scope: '/pro/' }).then(async (reg) => {
        if (!('PushManager' in window) || !('Notification' in window)) return;
        if (Notification.permission === 'denied') return setPush('blocked');
        const sub = await reg.pushManager.getSubscription();
        setPush(sub ? 'on' : 'off');
        if (sub) fetch(`/api/pro/${k}/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) }).catch(() => undefined);
      }).catch(() => undefined);
    }
    if (navigator.onLine) void flush();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('cb-queue', q); window.removeEventListener('beforeinstallprompt', bip); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function flush() {
    const items = readQueue(k);
    if (!items.length) return;
    try {
      const res = await fetch(`/api/pro/${k}/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
      if (!res.ok) return;
      const r = await res.json() as { done: string[]; failed: { id: string; reason: string }[] };
      const gone = new Set([...r.done, ...r.failed.map((f) => f.id)]);
      writeQueue(k, readQueue(k).filter((x) => !gone.has(x.id)));
      setNote(r.failed.length ? `Sent ${r.done.length}. ${r.failed.length} could not be sent: ${r.failed[0].reason}` : `Back online: sent ${r.done.length} offline update${r.done.length === 1 ? '' : 's'}.`);
      setTimeout(() => location.reload(), 1200);
    } catch { /* still offline */ }
  }

  async function turnOnPush() {
    setPush('busy');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setPush(perm === 'denied' ? 'blocked' : 'off');
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await fetch(`/api/pro/${k}/push`).then((r) => r.json());
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      await fetch(`/api/pro/${k}/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
      setPush('on'); setNote('Job alerts are on for this phone.');
    } catch { setPush('off'); setNote('Could not turn on alerts. On iPhone, add this app to your Home Screen first.'); }
  }

  const bar = 'fixed inset-x-0 bottom-[var(--cb-tabbar,0px)] z-40 flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-[13.5px]';
  return (
    <>
      {!online && <div className={`${bar} bg-slate-900 text-white`}>You&apos;re offline. Saved jobs still open, and taps are sent when you&apos;re back online.{queued ? ` (${queued} waiting)` : ''}</div>}
      {online && queued > 0 && <div className={`${bar} bg-amber-100 text-amber-900`}>{queued} offline update{queued === 1 ? '' : 's'} waiting <button className="btn-ghost btn-sm" onClick={() => void flush()}>Send now</button></div>}
      {note && <div className="fixed inset-x-0 top-3 z-50 mx-auto w-fit rounded-lg bg-slate-900 px-4 py-2 text-[13.5px] text-white shadow-lg" onClick={() => setNote('')}>{note}</div>}
      {push === 'off' && <button className="btn-ghost btn-sm" onClick={() => void turnOnPush()} title="Get a notification on this phone for new and changed jobs">🔔 Job alerts</button>}
      {push === 'busy' && <span className="text-muted">Turning on...</span>}
      {install && <button className="btn-ghost btn-sm" onClick={() => { void install.prompt(); setInstall(null); }}>Install app</button>}
    </>
  );
}

/** A job action form that still works offline: the tap is queued with its time and sent later. */
export function OfflineForm({ k, type, bookingId, action, className, children }: { k: string; type: QueuedAction['type']; bookingId: number; action: (fd: FormData) => void | Promise<void>; className?: string; children: React.ReactNode }) {
  return (
    <form action={action} className={className} onSubmit={(e) => {
      if (navigator.onLine) return;
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const fields: Record<string, string> = {};
      fd.forEach((v, name) => { if (typeof v === 'string' && !name.startsWith('$')) fields[name] = v; });
      writeQueue(k, [...readQueue(k).filter((x) => !(x.type === type && x.bookingId === bookingId && type === 'tick')), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, type, bookingId, at: new Date().toISOString(), fields }]);
      const btn = e.currentTarget.querySelector('button');
      if (btn) { btn.textContent = 'Saved offline ✓'; btn.setAttribute('disabled', ''); }
    }}>{children}</form>
  );
}
