import Link from 'next/link';
import { ForgotForm } from '@/components/AreaAuth';
export const metadata = { title: 'Reset password' };
export default function Page() {
  return <><h1 className="mb-4 text-xl font-semibold">Reset your password</h1><ForgotForm area="admin" companyKey="" /><p className="mt-4 text-center"><Link href="/admin/login" className="text-brand-700 underline">Back to log in</Link></p></>;
}
