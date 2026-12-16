import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The pricing and availability engine lives in ../widget so the form and the server share one copy.
  outputFileTracingRoot: path.join(process.cwd(), '..'),
  experimental: { externalDir: true },
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  turbopack: { root: path.join(process.cwd(), '..') },
  // Type checking runs separately (npm run typecheck); TypeScript 7 has no JS API for Next to call.
  typescript: { ignoreBuildErrors: true },
};
export default nextConfig;
