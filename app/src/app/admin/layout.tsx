import type { Metadata, Viewport } from 'next';
import { brandForHost } from '@/lib/brand';

// The owner dashboard can be added to a phone's Home Screen and opens full screen like an app.
export async function generateMetadata(): Promise<Metadata> {
  const b = await brandForHost();
  return { manifest: '/admin/manifest.webmanifest', appleWebApp: { capable: true, title: b.name, statusBarStyle: 'default' }, icons: { apple: b.agencyId ? '/icons/apple-touch-icon.png' : '/icons/cd-apple.png' } };
}
export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export default function AdminRoot({ children }: { children: React.ReactNode }) { return children; }
