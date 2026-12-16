import type { Metadata, Viewport } from 'next';

// The owner dashboard can be added to a phone's Home Screen and opens full screen like an app.
export const metadata: Metadata = {
  manifest: '/admin/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'CleanBook', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};
export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export default function AdminRoot({ children }: { children: React.ReactNode }) { return children; }
