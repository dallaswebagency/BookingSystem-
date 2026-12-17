import { brandForHost } from '@/lib/brand';
import { AuthSplit } from '@/components/AuthSplit';
import { platformSettings } from '@/lib/platform';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const p = await platformSettings();
  const prices = p.plans.filter((x) => x.active).map((x) => x.price).filter((n) => n > 0);
  const from = prices.length ? `$${Math.min(...prices)}` : '$49';
  return <AuthSplit brand={await brandForHost()} trialDays={p.trialDays} fromPrice={from} reviews={p.reviews ?? []}>{children}</AuthSplit>;
}
