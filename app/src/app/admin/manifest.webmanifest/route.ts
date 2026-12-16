/** Lets the owner "Add to Home Screen" so the dashboard opens full screen like a normal app. */
export function GET() {
  return new Response(JSON.stringify({
    name: 'CleanBook', short_name: 'CleanBook', id: '/admin', start_url: '/admin', scope: '/admin',
    display: 'standalone', background_color: '#f4f7f6', theme_color: '#ffffff', description: 'Bookings, schedule and payments for your cleaning company',
    icons: [
      { src: '/icons/pro-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/pro-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/pro-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Add booking', url: '/admin/bookings/new' },
      { name: "Today's jobs", url: '/admin/bookings?folder=today' },
      { name: 'Text inbox', url: '/admin/inbox' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } });
}
