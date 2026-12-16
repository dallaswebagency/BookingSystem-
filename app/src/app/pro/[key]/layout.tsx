import type { Metadata, Viewport } from 'next';
import { companyByKey } from '@/lib/company';

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const company = await companyByKey(key);
  return {
    manifest: `/pro/${key}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: company?.config.company.name ?? 'My jobs', statusBarStyle: 'default' },
    icons: { apple: '/icons/apple-touch-icon.png' },
  };
}
export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export default function ProLayout({ children }: { children: React.ReactNode }) { return children; }
