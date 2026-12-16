import { currentUser } from '@/lib/auth';
import { exportResponse } from '@/lib/export';
import { logActivity } from '@/lib/log';

// The owner downloads all of the company's data (Settings > General > Your data).
export async function GET(req: Request) {
  const ctx = await currentUser('admin');
  if (!ctx || ctx.user.role !== 'owner') return new Response('Only the account owner can download all data.', { status: 403 });
  const what = new URL(req.url).searchParams.get('what');
  await logActivity(ctx.company.id, ctx.user, 'Downloaded company data', 'company', ctx.company.id, { what: what ?? 'backup' });
  return exportResponse(ctx.company.id, what);
}
