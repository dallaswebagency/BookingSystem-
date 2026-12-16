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
  return <AuthCard company={company} title="Provider log in"><LoginForm area="pro" companyKey={key} next={one((await searchParams).next)} /></AuthCard>;
}
