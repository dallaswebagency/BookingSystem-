import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { endSession } from '@/lib/auth';

// Old-style logout link. Link prefetching must never log anyone out, so prefetch requests are ignored.
export async function GET() {
  const h = await headers();
  if (h.get('next-router-prefetch') || h.get('purpose') === 'prefetch' || h.get('sec-purpose')?.includes('prefetch')) return new Response(null, { status: 204 });
  await endSession('admin');
  redirect('/admin/login');
}
