import type { Instrumentation } from 'next';

// Every server error is saved to the error log so platform admins see it on the Health page.
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const e = err as Error & { digest?: string };
    // "Not found" and redirects are normal control flow, not errors.
    if (e?.digest?.startsWith('NEXT_') || e?.message === 'NEXT_NOT_FOUND') return;
    const { recordError } = await import('./lib/errors');
    await recordError(String(e?.message ?? err), request.path, e?.digest);
  } catch { /* logging must never break the request */ }
};
