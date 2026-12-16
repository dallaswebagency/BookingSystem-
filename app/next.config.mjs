import path from 'node:path';

const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The pricing and availability engine lives in ../widget so the form and the server share one copy.
  outputFileTracingRoot: path.join(process.cwd(), '..'),
  // Database migrations are read from disk at start-up, so ship them with every server function.
  outputFileTracingIncludes: { '/**': ['./drizzle/**/*'] },
  experimental: { externalDir: true },
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  turbopack: { root: path.join(process.cwd(), '..') },
  // Type checking runs separately (npm run typecheck).
  typescript: { ignoreBuildErrors: true },
  // On Vercel the public URL defaults to the production domain, so links in emails work without extra setup.
  env: { APP_URL: process.env.APP_URL || vercelUrl },
  // The booking form script is loaded from customers' own websites.
  async headers() {
    return [{ source: '/widget.js', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=300' }] }];
  },
};
export default nextConfig;
