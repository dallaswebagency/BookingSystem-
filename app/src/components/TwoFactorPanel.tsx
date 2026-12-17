'use client';
import { useActionState } from 'react';

type Res = { error?: string; codes?: string[]; done?: string } | undefined;
type Act = (s: Res, fd: FormData) => Promise<Res>;

function Codes({ codes }: { codes: string[] }) {
  return (
    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <b className="block">Save your backup codes now</b>
      <p className="text-[13.5px] text-amber-900">Each one works once if you lose your phone. They won&apos;t be shown again.</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-[15px] sm:grid-cols-5">{codes.map((c) => <li key={c} className="rounded-lg bg-white px-2 py-1.5 text-center ring-1 ring-amber-200">{c}</li>)}</ul>
      <button type="button" className="btn-ghost btn-sm mt-3" onClick={() => navigator.clipboard?.writeText(codes.join('\n'))}>Copy codes</button>
    </div>
  );
}
const Err = ({ s }: { s: Res }) => s?.error ? <p className="mt-2 text-[13.5px] text-red-600">{s.error}</p> : null;
const CodeInput = () => <input name="code" className="input w-44 font-mono tracking-[0.2em]" inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" required />;

export function TwoFactorPanel({ enabled, enabledAt, backupLeft, qr, secret, sealed, enable, disable, regen }: {
  enabled: boolean; enabledAt?: string; backupLeft?: number; qr?: string; secret?: string; sealed?: string; enable: Act; disable: Act; regen: Act;
}) {
  const [es, enableAct, ep] = useActionState(enable, undefined);
  const [ds, disableAct, dp] = useActionState(disable, undefined);
  const [rs, regenAct, rp] = useActionState(regen, undefined);
  if (es?.codes) return (
    <div className="card p-5"><span className="pill bg-emerald-50 text-emerald-700">On</span><h2 className="mt-2 text-[17px] font-bold">Two-step login is on</h2>
      <p className="text-[14px] text-muted">From now on you&apos;ll enter a code from your app after your password.</p><Codes codes={es.codes} /></div>
  );
  if (!enabled) return (
    <div className="card p-5">
      <h2 className="text-[17px] font-bold">Turn on two-step login</h2>
      <p className="mb-4 text-[14px] text-muted">Even if someone learns your password, they can&apos;t sign in without your phone.</p>
      <ol className="grid gap-5 md:grid-cols-[auto_1fr]">
        <li className="flex flex-col items-center gap-2">{qr && <img src={qr} alt="QR code to scan with your authenticator app" className="size-[180px] rounded-xl ring-1 ring-line" />}</li>
        <li className="space-y-3 text-[14px]">
          <p><b>1.</b> Open an authenticator app on your phone, like Google Authenticator, Microsoft Authenticator, 1Password or Authy.</p>
          <p><b>2.</b> Scan the QR code. Can&apos;t scan? Type this key instead:<br /><code className="mt-1 inline-block break-all rounded-lg bg-canvas px-2 py-1 font-mono text-[13px]">{secret?.replace(/(.{4})/g, '$1 ').trim()}</code></p>
          <form action={enableAct}>
            <input type="hidden" name="sealed" value={sealed} />
            <p className="mb-2"><b>3.</b> Enter the 6-digit code the app shows.</p>
            <div className="flex flex-wrap items-center gap-2"><CodeInput /><button className="btn-primary" disabled={ep}>{ep ? 'Checking...' : 'Turn on'}</button></div>
            <Err s={es} />
          </form>
        </li>
      </ol>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="card p-5">
        <span className="pill bg-emerald-50 text-emerald-700">On</span>
        <h2 className="mt-2 text-[17px] font-bold">Two-step login is on</h2>
        <p className="text-[14px] text-muted">Turned on {enabledAt ? new Date(enabledAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''}. {backupLeft ?? 0} backup code{backupLeft === 1 ? '' : 's'} left.</p>
      </div>
      <form action={regenAct} className="card p-5">
        <b className="block">New backup codes</b>
        <p className="mb-3 text-[13.5px] text-muted">Makes 10 new codes and stops the old ones working. Enter a code from your app to confirm.</p>
        <div className="flex flex-wrap items-center gap-2"><CodeInput /><button className="btn-ghost" disabled={rp}>Make new codes</button></div>
        <Err s={rs} />{rs?.codes && <Codes codes={rs.codes} />}
      </form>
      <form action={disableAct} className="card p-5">
        <b className="block">Turn off two-step login</b>
        <p className="mb-3 text-[13.5px] text-muted">Your account will only need your password. Enter a code from your app or a backup code to confirm.</p>
        <div className="flex flex-wrap items-center gap-2"><CodeInput /><button className="btn-ghost text-red-700" disabled={dp}>Turn off</button></div>
        <Err s={ds} />
      </form>
    </div>
  );
}
