import { companyByKey } from '@/lib/company';

/** Lets providers "Add to Home Screen" so the staff app opens like a normal app. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const company = await companyByKey(key);
  const name = company?.config.company.name ?? 'Cleaning Digital';
  const color = company?.config.company.brandColor || '#0f766e';
  return new Response(JSON.stringify({
    name: `${name} Staff`, short_name: name.length > 12 ? 'My jobs' : name, id: `/pro/${key}`, start_url: `/pro/${key}`, scope: `/pro/${key}`,
    display: 'standalone', background_color: '#ffffff', theme_color: color, description: `Your jobs at ${name}`,
    icons: [
      { src: '/icons/pro-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/pro-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/pro-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } });
}
