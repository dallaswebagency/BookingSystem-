/** Lets the owner "Add to Home Screen" so the dashboard opens full screen like a normal app. */
import { brandForHost } from '@/lib/brand';

export async function GET() {
  const b = await brandForHost();
  return new Response(JSON.stringify({
    name: b.name, short_name: b.name.slice(0, 12), id: '/admin', start_url: '/admin', scope: '/admin',
    display: 'standalone', background_color: '#f6f7fb', theme_color: '#ffffff', description: 'Bookings, schedule and payments for your cleaning company',
    icons: b.agencyId ? [
      { src: '/icons/pro-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/pro-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/pro-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ] : [
      { src: '/icons/cd-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/cd-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/cd-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Add booking', url: '/admin/bookings/new' },
      { name: "Today's jobs", url: '/admin/bookings?folder=today' },
      { name: 'Text inbox', url: '/admin/inbox' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } });
}
