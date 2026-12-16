import { companyByKey } from '@/lib/company';

/** Lets customers keep their bookings on their Home Screen like an app. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const company = await companyByKey(key);
  const name = company?.config.company.name ?? 'Cleaning Digital';
  const color = company?.config.company.brandColor || '#0f766e';
  return new Response(JSON.stringify({
    name, short_name: name.length > 12 ? 'My cleans' : name, id: `/portal/${key}`, start_url: `/portal/${key}`, scope: `/portal/${key}`,
    display: 'standalone', background_color: '#f4f7f6', theme_color: color, description: `Your cleans with ${name}`,
    icons: [
      { src: '/icons/pro-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/pro-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/pro-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } });
}
