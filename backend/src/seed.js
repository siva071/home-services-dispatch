import { tx } from './db.js';
import { schema } from './schema.js';
import { BASE_AREA, areas, customers, services, vendors, workers } from './sample.js';

// Creates the tables, then adds the sample data only if the database is empty.
export async function prepareDatabase() {
  return tx(async (q) => {
    await q('SELECT pg_advisory_xact_lock(4102)');   // two servers starting together take turns
    await q(schema);
    const filled = (await q('SELECT 1 FROM users LIMIT 1')).length > 0;
    const hasBase = (await q('SELECT 1 FROM areas WHERE name=$1', [BASE_AREA])).length > 0;
    if (!hasBase) {
      for (const a of areas) await q('INSERT INTO areas (name, lat, lng) VALUES ($1,$2,$3) ON CONFLICT (name) DO NOTHING', a);
      // A demo database made before the base area was added: move the sample workers near it, once.
      for (const [name, area] of filled ? workers : []) {
        await q(`UPDATE workers SET area_id = (SELECT id FROM areas WHERE name=$2)
                 WHERE user_id IN (SELECT id FROM users WHERE name=$1 AND role='worker')`, [name, area]);
      }
    }
    if (filled) { await addVendors(q); return false; }
    for (const s of services) await q('INSERT INTO services (name, price) VALUES ($1,$2)', s);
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
    await addVendors(q);
    return true;
  });
}

// Adds the sample vendors once, also to a demo database made before vendors existed.
async function addVendors(q) {
  if ((await q(`SELECT 1 FROM users WHERE role='vendor' LIMIT 1`)).length) return;
  for (const [i, [name, team]] of vendors.entries()) {
    const [v] = await q(`INSERT INTO users (name, phone, role) VALUES ($1,$2,'vendor') RETURNING id`, [name, `555-015${i}`]);
    await q(`UPDATE workers SET vendor_id=$1 WHERE user_id IN (SELECT id FROM users WHERE role='worker' AND name = ANY($2))`, [v.id, team]);
  }
}
