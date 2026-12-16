'use client';

/** Shown instead of Next's bare "Application error" page. */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="card max-w-md p-6 text-center">
        <h1 className="text-[20px] font-semibold">This page could not load</h1>
        <p className="mt-2 text-muted">Please try again in a moment. If you just set this up, check that a database is connected in Vercel, under Storage.</p>
        <button className="btn-primary mt-4" onClick={() => reset()}>Try again</button>
      </div>
    </div>
  );
}
