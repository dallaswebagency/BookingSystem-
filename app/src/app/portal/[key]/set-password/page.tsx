import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { AuthCard } from '@/components/PublicShell';
import { SetPasswordForm } from '@/components/AreaAuth';
import { one, type SP } from '@/lib/params';
export const metadata = { title: 'Set your password' };
export default async function Page({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: SP }) {
  const key = (await params).key;
  const company = await companyByKey(key);
  if (!company) notFound();
  return <AuthCard company={company} title="Set your password"><SetPasswordForm area="portal" companyKey={key} token={one((await searchParams).token)} /></AuthCard>;
}
