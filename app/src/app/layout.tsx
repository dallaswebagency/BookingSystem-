import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: { default: 'CleanBook', template: '%s | CleanBook' }, description: 'Booking and scheduling for cleaning companies' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
