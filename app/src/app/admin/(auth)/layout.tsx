import { brandForHost } from '@/lib/brand';
import { AuthSplit } from '@/components/AuthSplit';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthSplit brand={await brandForHost()}>{children}</AuthSplit>;
}
