import { brandForHost } from '@/lib/brand';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const b = await brandForHost();
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center text-2xl font-bold" style={{ color: b.color }}>{b.logoUrl ? <img src={b.logoUrl} alt={b.name} className="h-10 w-auto" /> : b.name}</div>
        <div className="card p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
