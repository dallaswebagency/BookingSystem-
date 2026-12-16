export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-2xl font-bold text-brand-700">CleanBook</div>
        <div className="card p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
