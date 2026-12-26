import { randomBytes } from 'node:crypto';
import { access, readFile, writeFile } from 'node:fs/promises';

const env = new URL('../.env', import.meta.url);
try {
  await access(env);
} catch {
  const text = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  await writeFile(env, text.replace('JWT_SECRET=', 'JWT_SECRET=' + randomBytes(32).toString('hex')));
  console.log('Created backend/.env');
}
await import('./env.js');
const { pool } = await import('./db.js');
const { prepareDatabase } = await import('./seed.js');
console.log((await prepareDatabase()) ? 'Database ready, sample data added.' : 'Database ready, existing data kept.');
await pool.end();
