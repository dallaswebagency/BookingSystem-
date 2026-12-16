import { notFound } from 'next/navigation';
import { companyByKey } from '@/lib/company';
import { AuthCard } from '@/components/PublicShell';
import { ForgotForm } from '@/components/AreaAuth';
export const metadata = { title: 'Reset password' };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key;
  const company = await companyByKey(key);
  if (!company) notFound();
  return <AuthCard company={company} title="Get a password link"><ForgotForm area="portal" companyKey={key} /></AuthCard>;
}
