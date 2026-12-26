import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));   // lets Next.js use the backend folder

export default {
  turbopack: { root },
  outputFileTracingRoot: root,
  async rewrites() {
    if (process.env.VERCEL) return [];                        // handled by pages/api/[...path].js
    const api = process.env.API_URL || 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};
