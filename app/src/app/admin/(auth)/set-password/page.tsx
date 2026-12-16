import { SetPasswordForm } from '@/components/AreaAuth';
import { one, type SP } from '@/lib/params';
export const metadata = { title: 'Set your password' };
export default async function Page({ searchParams }: { searchParams: SP }) {
  const token = one((await searchParams).token);
  return <><h1 className="mb-4 text-xl font-semibold">Set your password</h1><SetPasswordForm area="admin" companyKey="" token={token} /></>;
}
