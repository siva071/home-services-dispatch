import { tx } from './db.js';
import { BASE_AREA } from './sample.js';
import { assign, lockAssignments, note } from './assign.js';

export const AUTO_COUNT = 100;     // demo orders per start, so a forgotten tab cannot fill the database

// Places one random order for one of the customers and assigns it, the same way a real order is assigned.
async function demoOrder(q) {
  const [o] = await q(`INSERT INTO orders (customer_id, service_id, area_id, address, day, slot, price)
    SELECT c.id, s.id, a.id, 'Sample address',
      (now() AT TIME ZONE 'Asia/Kolkata')::date + 1 + floor(random() * 6)::int, floor(random() * 4)::int, s.price
    FROM (SELECT id FROM users WHERE role='customer' AND name <> 'Sample customer' ORDER BY random() LIMIT 1) c,
         (SELECT id, price FROM services ORDER BY random() LIMIT 1) s,
         (SELECT id FROM areas WHERE name=$1) a
    RETURNING id`, [BASE_AREA]);
  if (!o) return;
  await note(q, o.id, 'Automatic demo order received');
  await assign(q, o.id);
}

// Called often. Places an order only when automatic orders are on and the next one is due.
// With a 5 minute gap, the next one comes after a random 1 to 5 minutes. Short gaps are exact.
export const autoOrder = () => tx(async (q) => {
  const [due] = await q(`UPDATE settings SET auto_left = auto_left - 1,
      auto_next = now() + make_interval(secs => CASE WHEN auto_gap > 60 THEN 60 + random() * (auto_gap - 60) ELSE auto_gap END)
    WHERE auto_left > 0 AND auto_next <= now() RETURNING id`);
  if (!due) return;
  await lockAssignments(q);
  await demoOrder(q);
});
