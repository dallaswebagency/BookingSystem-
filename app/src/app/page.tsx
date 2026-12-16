import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-6">
      <div className="text-2xl font-bold text-brand-700">CleanBook</div>
      <h1 className="text-3xl font-semibold leading-tight">Booking, scheduling and payments for cleaning companies.</h1>
      <p className="text-muted">One booking form that works on any website, plus the dashboard to run the jobs behind it.</p>
      <div className="flex gap-3">
        <Link href="/admin/signup" className="btn-primary">Start your company</Link>
        <Link href="/admin/login" className="btn-ghost">Log in</Link>
      </div>
    </main>
  );
}
