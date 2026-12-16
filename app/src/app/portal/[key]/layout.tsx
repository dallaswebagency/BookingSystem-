import type { Metadata, Viewport } from 'next';
import { companyByKey } from '@/lib/company';

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const company = await companyByKey(key);
  return {
    manifest: `/portal/${key}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: company?.config.company.name ?? 'My cleans', statusBarStyle: 'default' },
    icons: { apple: '/icons/apple-touch-icon.png' },
  };
}
export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export default function PortalLayout({ children }: { children: React.ReactNode }) { return children; }
