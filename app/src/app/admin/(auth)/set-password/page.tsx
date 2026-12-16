import { SetPasswordForm } from '@/components/AreaAuth';
import { AuthHeading } from '@/components/AuthSplit';
import { one, type SP } from '@/lib/params';
export const metadata = { title: 'Set your password' };
export default async function Page({ searchParams }: { searchParams: SP }) {
  const token = one((await searchParams).token);
  return <><AuthHeading eyebrow="Business dashboard" title="Set your password" /><SetPasswordForm area="admin" companyKey="" token={token} /></>;
}
