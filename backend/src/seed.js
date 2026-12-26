import { readFile } from 'node:fs/promises';
import { tx } from './db.js';
import { areas, customers, services, workers } from './sample.js';

// Creates the tables, then adds the sample data only if the database is empty.
export async function prepareDatabase() {
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  return tx(async (q) => {
    await q('SELECT pg_advisory_xact_lock(4102)');   // two servers starting together take turns
    await q(schema);
    if ((await q('SELECT 1 FROM users LIMIT 1')).length) return false;
    for (const s of services) await q('INSERT INTO services (name, price) VALUES ($1,$2)', s);
    for (const a of areas) await q('INSERT INTO areas (name, lat, lng) VALUES ($1,$2,$3)', a);
    let n = 0;
    const user = async (name, role) =>
      (await q('INSERT INTO users (name, phone, role) VALUES ($1,$2,$3) RETURNING id',
        [name, `555-01${String(n++).padStart(2, '0')}`, role]))[0].id;
    await user('Admin', 'admin');
    for (const c of customers) await user(c, 'customer');
    for (const [name, area, rating, skills] of workers) {
      const id = await user(name, 'worker');
      await q(`INSERT INTO workers (user_id, area_id, base_rating, rating)
               SELECT $1, id, $3, $3 FROM areas WHERE name = $2`, [id, area, rating]);
      await q(`INSERT INTO worker_services SELECT $1, id FROM services WHERE name = ANY($2)`, [id, skills]);
    }
    return true;
  });
}
