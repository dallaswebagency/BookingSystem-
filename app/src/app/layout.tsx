import type { Metadata } from 'next';
import './globals.css';

import { brandForHost } from '@/lib/brand';

export async function generateMetadata(): Promise<Metadata> {
  const b = await brandForHost();
  return { title: { default: b.name, template: `%s | ${b.name}` }, description: 'Booking and scheduling for cleaning companies' };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400..800;1,400..700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
