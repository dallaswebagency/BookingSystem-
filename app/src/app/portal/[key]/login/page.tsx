import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { AuthCard } from '@/components/PublicShell';
import { LoginForm } from '@/components/AreaAuth';
import { one, type SP } from '@/lib/params';
export const metadata = { title: 'Log in' };
export default async function Page({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const company = await companyByKey(key);
  if (!company) notFound();
  return <AuthCard company={company} title="Log in to see your bookings"><LoginForm area="portal" companyKey={key} next={one((await searchParams).next)} /><p className="mt-4 text-center text-muted">No account yet? <a href={`/book/${key}`} className="text-brand-700 underline">Book a clean</a> and we set one up for you.</p></AuthCard>;
}
