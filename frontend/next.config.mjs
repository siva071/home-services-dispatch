/** The browser only talks to Next.js, which passes /api calls to Express. */
export default {
  async rewrites() {
    const api = process.env.API_URL || 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};
