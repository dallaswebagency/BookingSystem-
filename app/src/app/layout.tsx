import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: { default: 'CleanBook', template: '%s | CleanBook' }, description: 'Booking and scheduling for cleaning companies' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:ital,wght@0,400..700;1,400..700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
