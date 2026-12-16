import Link from 'next/link';
import Script from 'next/script';
import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { PublicShell } from '@/components/PublicShell';

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const c = await companyByKey((await params).key);
  return { title: c ? `Book a clean with ${c.name}` : 'Book' };
}

/** Hosted booking page: the same form as the embed code, for companies without a website (or for ads and texts). */
export default async function BookPage({ params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key;
  const company = await companyByKey(key);
  if (!company) notFound();
  if (company.status === 'suspended') return (
    <PublicShell company={company}>
      <div className="card mx-auto mt-6 max-w-md p-6 text-center"><h1 className="text-xl font-semibold">Online booking is paused</h1><p className="mt-2 text-muted">Please call {company.config.company.phone || 'us'} to book a clean.</p></div>
    </PublicShell>
  );
  return (
    <PublicShell company={company} wide right={<Link href={`/portal/${key}`} className="btn-ghost btn-sm">My bookings</Link>}>
      <div id="cleanbook" data-company={key} />
      <Script src="/widget.js" strategy="afterInteractive" />
    </PublicShell>
  );
}
