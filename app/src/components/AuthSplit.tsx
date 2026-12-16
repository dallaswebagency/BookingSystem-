import type { Brand } from '@/lib/brand';

/**
 * Two-panel sign-in screen: a brand panel with the tagline on the left, the form card on the right.
 * On phones the brand panel shrinks to a short header above the form.
 */
export function AuthSplit({ brand, children, wide }: { brand: Brand; children: React.ReactNode; wide?: boolean }) {
  const deep = `color-mix(in srgb, ${brand.color} 45%, #12050a)`;
  const logoDark = brand.logoOnDark ? <img src={brand.logoOnDark} alt={brand.name} className="h-10 w-auto lg:h-11" /> : <span className="text-[22px] font-bold text-white">{brand.name}</span>;
  return (
    <main className="min-h-screen bg-[#f5f6fb] lg:flex lg:items-center lg:justify-center lg:p-8">
      <div className={`mx-auto w-full overflow-hidden bg-white lg:grid lg:grid-cols-[1.08fr_1fr] lg:rounded-[28px] lg:shadow-[0_30px_80px_-40px_rgba(20,26,43,0.35)] ${wide ? 'lg:max-w-6xl' : 'lg:max-w-5xl'}`}>
        <section
          className="relative isolate flex flex-col items-center justify-between overflow-hidden px-8 py-8 text-center text-white lg:min-h-[600px] lg:py-12"
          style={{ background: `radial-gradient(120% 80% at 75% 15%, color-mix(in srgb, ${brand.color} 82%, white) 0%, ${brand.color} 30%, ${deep} 100%)` }}
        >
          {/* Soft rings, as on the News Room sign-in */}
          <div aria-hidden className="pointer-events-none absolute -bottom-[45%] -left-[30%] -z-10 aspect-square w-[130%] rounded-full border border-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-[30%] -left-[15%] -z-10 aspect-square w-[100%] rounded-full border border-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-[15%] left-0 -z-10 aspect-square w-[70%] rounded-full bg-white/[0.04]" />
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 -z-10 size-72 rounded-full bg-white/10 blur-3xl" />

          <div>{logoDark}</div>
          <div className="my-6 hidden lg:block">
            <h2 className="text-[46px] font-extrabold leading-[1.05] tracking-[-0.035em]">Bookings that<br /><span className="text-[#ffc2cb]">run themselves.</span></h2>
            <p className="mx-auto mt-5 max-w-sm text-[15.5px] leading-relaxed text-white/80">Online booking, your cleaners, payments and repeat customers, in one place built for cleaning companies.</p>
          </div>
          <p className="hidden text-[11px] font-semibold uppercase tracking-[0.28em] text-white/55 lg:block">Clean homes. Clear schedules.<br />Happy customers.</p>
        </section>
        <section className="flex items-center justify-center px-5 py-8 sm:px-10 lg:px-14 lg:py-12">
          <div className="w-full max-w-[400px]">
            <div className="mb-7 hidden justify-center lg:flex">
              {brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} className="h-11 w-auto" /> : <span className="text-[22px] font-bold" style={{ color: brand.color }}>{brand.name}</span>}
            </div>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export function AuthHeading({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-brand-600">{eyebrow}</p>
      <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
      {sub && <p className="mt-1.5 text-[14.5px] text-muted">{sub}</p>}
    </div>
  );
}
