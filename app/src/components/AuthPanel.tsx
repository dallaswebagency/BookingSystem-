'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export interface PanelReview { quote: string; name: string; role: string; source?: string }

type Slide = { kind: 'review'; r: PanelReview } | { kind: 'story'; time: string; title: string; text: string };

// What a day with the tool looks like. Shown until real reviews of the booking tool are added in Super admin.
const STORIES: Slide[] = [
  { kind: 'story', time: '11:04 PM', title: 'New booking while you sleep', text: 'A customer picks a deep clean, sees the exact price and books. It is on your calendar by morning.' },
  { kind: 'story', time: '7:45 AM', title: 'Job sent to your cleaner', text: 'Address, checklist and notes land on their phone. They tap to clock in when they arrive.' },
  { kind: 'story', time: '1:20 PM', title: 'Paid after the clean', text: 'The card saved at booking is charged when the job is marked done. No chasing invoices.' },
  { kind: 'story', time: '3:10 PM', title: 'Half-finished inquiry saved', text: 'Someone left the form at step 3. They get a friendly reminder and finish their booking.' },
  { kind: 'story', time: 'Every 2 weeks', title: 'Repeat clients rebook themselves', text: 'Recurring plans schedule the next visit and send reminders for you.' },
];

/** One slide at a time, moving every 6 seconds. Pauses while the visitor hovers it. */
function Slider({ reviews }: { reviews: PanelReview[] }) {
  const slides: Slide[] = reviews.length ? reviews.map((r) => ({ kind: 'review' as const, r })) : STORIES;
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold || slides.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [hold, slides.length]);
  const isReview = slides[0]?.kind === 'review';
  return (
    <figure className="relative w-full overflow-hidden rounded-2xl bg-white/10 p-5 text-left ring-1 ring-white/20 backdrop-blur" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} aria-roledescription="carousel" aria-label={isReview ? 'What clients say' : 'How it works'}>
      {isReview
        ? <div className="mb-2 flex items-center gap-1 text-[#ffd166]" aria-label="5 stars">{Array.from({ length: 5 }, (_, k) => <svg key={k} viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden><path d="M12 3.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L12 16.8 6.7 19.7l1.2-5.9L3.4 9.7l6-.7z" /></svg>)}</div>
        : <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.16em] text-white/60">A day with Cleaning Digital</p>}
      <div className="grid">
        {slides.map((s, k) => (
          <div key={k} aria-hidden={k !== i} className={`col-start-1 row-start-1 transition-all duration-700 ${k === i ? 'translate-x-0 opacity-100' : k < i ? '-translate-x-6 opacity-0' : 'translate-x-6 opacity-0'}`}>
            {s.kind === 'review' ? <>
              <blockquote className="text-[16px] font-medium leading-snug">&ldquo;{s.r.quote}&rdquo;</blockquote>
              <figcaption className="mt-3 text-[13px] text-white/75"><b className="text-white">{s.r.name}</b>{s.r.role ? `, ${s.r.role}` : ''}{s.r.source && <span className="block text-[11.5px] text-white/55">{s.r.source}</span>}</figcaption>
            </> : (
              <div className="flex gap-3.5">
                <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-white text-[color:var(--color-brand-600)] shadow-sm">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
                </span>
                <div className="min-w-0">
                  <span className="text-[12px] font-semibold text-white/60">{s.time}</span>
                  <b className="block text-[16.5px] leading-snug">{s.title}</b>
                  <p className="mt-1 text-[14px] leading-snug text-white/80">{s.text}</p>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="mt-4 flex gap-1.5">{slides.map((_, k) => (
          <button key={k} type="button" onClick={() => setI(k)} aria-label={`Show slide ${k + 1}`} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'}`} />
        ))}</div>
      )}
    </figure>
  );
}

const Check = () => (
  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  </span>
);

/** Left brand panel copy. Sign-up gets reviews, selling points and who we are; every other auth page keeps the short tagline. */
export function AuthPanel({ trialDays, fromPrice, reviews, showAbout }: { trialDays: number; fromPrice: string; reviews: PanelReview[]; showAbout: boolean }) {
  const path = usePathname();
  if (path?.endsWith('/signup')) {
    const points: [string, string][] = [
      ['Bookings and inquiries in one inbox', 'An instant-price booking form for your website, plus every lead and quote request in one list.'],
      ['Your team, sorted', 'Jobs go to your cleaners\u2019 phones with checklists, photos and clock-in.'],
      ['Get paid on time', 'Cards are saved at booking and charged after the clean.'],
      ['Repeat customers on autopilot', 'Weekly and biweekly plans book themselves, with reminders sent for you.'],
    ];
    return (
      <div className="my-6 hidden w-full max-w-md space-y-7 text-left lg:block">
        <Slider reviews={reviews} />
        <div>
          <h2 className="text-[34px] font-extrabold leading-[1.08] tracking-[-0.03em]">Run bookings and inquiries<br /><span className="text-[#ffc2cb]">without the chaos.</span></h2>
          <ul className="mt-5 space-y-3.5">
            {points.map(([t, d]) => (
              <li key={t} className="flex gap-3"><Check /><span><b className="block text-[15px]">{t}</b><span className="text-[13.5px] leading-snug text-white/75">{d}</span></span></li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-4 rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/20">
          <div className="leading-tight"><span className="block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/60">After your trial</span><span className="text-[24px] font-extrabold">{fromPrice}</span><span className="text-[14px] text-white/70"> /month</span></div>
          <span className="ml-auto text-right text-[13px] leading-snug text-white/80">{trialDays} days free<br />No card needed</span>
        </div>
        {showAbout && (
          <section className="border-t border-white/15 pt-6">
            <h3 className="text-[11.5px] font-bold uppercase tracking-[0.18em] text-white/60">About Cleaning Digital</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-white/85">A marketing agency built only for cleaning companies. We help residential and commercial cleaners across Canada get more clients with websites, local SEO, Google and Meta ads, and booking systems like this one. Our founders bring more than 15 years of experience each.</p>
            <ul className="mt-4 space-y-2 text-[14px]">
              <li><a href="tel:+15878125606" className="flex items-center gap-2.5 hover:underline"><Ico d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />+1 (587) 812-5606</a></li>
              <li><a href="mailto:nick@cleaningdigital.ca" className="flex items-center gap-2.5 hover:underline"><Ico d="M3 6h18v12H3zM3 7l9 6 9-6" />nick@cleaningdigital.ca</a></li>
              <li className="flex items-center gap-2.5"><Ico d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6" />Office: Cochrane, Alberta</li>
              <li><a href="https://cleaningdigital.ca" target="_blank" rel="noopener" className="flex items-center gap-2.5 font-semibold hover:underline"><Ico d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9" />cleaningdigital.ca</a></li>
            </ul>
          </section>
        )}
      </div>
    );
  }
  return (
    <div className="my-6 hidden lg:block">
      <h2 className="text-[46px] font-extrabold leading-[1.05] tracking-[-0.035em]">Bookings that<br /><span className="text-[#ffc2cb]">run themselves.</span></h2>
      <p className="mx-auto mt-5 max-w-sm text-[15.5px] leading-relaxed text-white/80">Online booking, your cleaners, payments and repeat customers, in one place built for cleaning companies.</p>
    </div>
  );
}

const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="size-[17px] shrink-0 text-white/70" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
