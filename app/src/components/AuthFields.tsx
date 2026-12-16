'use client';
import { useState } from 'react';
import { Icon, type IconName } from './Icon';

const box = 'flex items-center gap-2.5 rounded-xl border border-line bg-[#f8f9fc] px-3.5 transition focus-within:border-brand-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-100';
const field = 'h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#98a2b3] lg:text-[15px]';

/** A sign-in input with an icon inside the box. */
export function IconField({ label, icon, aside, ...input }: { label: string; icon: IconName; aside?: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-[13.5px] font-semibold text-ink">{label}{aside}</span>
      <span className={box}><Icon name={icon} className="size-[18px] shrink-0 text-[#98a2b3]" /><input className={field} {...input} /></span>
    </label>
  );
}

/** Password input with a show/hide button. */
export function PasswordField({ label = 'Password', aside, ...input }: { label?: string; aside?: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-[13.5px] font-semibold text-ink">{label}{aside}</span>
      <span className={box}>
        <Icon name="lock" className="size-[18px] shrink-0 text-[#98a2b3]" />
        <input className={field} type={show ? 'text' : 'password'} {...input} />
        <button type="button" onClick={() => setShow((v) => !v)} className="grid size-8 place-items-center rounded-lg text-[#98a2b3] hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
          <Icon name={show ? 'eyeOff' : 'eye'} className="size-[18px]" />
        </button>
      </span>
    </label>
  );
}
