// Used on Vercel, through frontend/pages/api/[...path].js. On your own computer, src/server.js is used instead.
import express from 'express';
import { app } from './src/app.js';
import { prepareDatabase } from './src/seed.js';

let ready;
const server = express();
server.use(async (_req, res, next) => {
  if (!process.env.DATABASE_URL || (process.env.JWT_SECRET || '').length < 32) {
    return res.status(503).json({ error: 'The database is not connected yet' });
  }
  try {
    await (ready ??= prepareDatabase());
  } catch (e) {
    ready = undefined;   // try again on the next request
    console.error('Database setup failed:', e.message);
    return res.status(503).json({ error: 'Cannot reach the database' });
  }
  next();
});
server.use(app);
export default server;
