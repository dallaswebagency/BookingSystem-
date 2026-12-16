import { brandForHost } from '@/lib/brand';

export default async function SuperAuthLayout({ children }: { children: React.ReactNode }) {
  const b = await brandForHost();
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center"><div className="text-2xl font-bold text-white">{b.name}</div><div className="text-[13px] font-medium uppercase tracking-wider text-slate-400">{b.agencyId ? 'Agency admin' : 'Platform admin'}</div></div>
        <div className="card p-6 shadow-xl">{children}</div>
      </div>
    </main>
  );
}
