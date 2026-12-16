import Link from 'next/link';
import { AuthHeading } from '@/components/AuthSplit';
import { ForgotForm } from '@/components/AreaAuth';
export const metadata = { title: 'Reset password' };
export default function Page() {
  return <><AuthHeading eyebrow="Business dashboard" title="Reset your password" sub="We will email you a link to choose a new one." /><ForgotForm area="admin" companyKey="" /><p className="mt-4 text-center"><Link href="/admin/login" className="text-brand-700 underline">Back to log in</Link></p></>;
}
