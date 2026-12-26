import { fileURLToPath } from 'node:url';

// The vendor app has no server or database of its own. /api calls go to the main app,
// so both apps always show the same orders and workers.
const api = process.env.API_URL ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:4000' : 'https://home-services-dispatch.vercel.app');

export default {
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
  async rewrites() { return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]; },
};
