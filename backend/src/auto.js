import { tx } from './db.js';
import { assign, lockAssignments, note } from './assign.js';

export const AUTO_COUNT = 20;      // sample orders per start
const EVERY_SECONDS = 6;
const NAME = 'Sample customer';

// Makes one random sample order and assigns it, the same way a real order is assigned.
async function sampleOrder(q) {
  await q(`INSERT INTO users (name, phone, role) SELECT $1, '555-0199', 'customer'
           WHERE NOT EXISTS (SELECT 1 FROM users WHERE name=$1 AND role='customer')`, [NAME]);
  const [o] = await q(`INSERT INTO orders (customer_id, service_id, area_id, address, day, slot, price)
    SELECT c.id, s.id, a.id, 'Sample address',
      (now() AT TIME ZONE 'Asia/Kolkata')::date + 1 + floor(random() * 6)::int, floor(random() * 4)::int, s.price
    FROM (SELECT id FROM users WHERE name=$1 AND role='customer' ORDER BY id LIMIT 1) c,
         (SELECT id, price FROM services ORDER BY random() LIMIT 1) s,
         (SELECT id FROM areas ORDER BY random() LIMIT 1) a
    RETURNING id`, [NAME]);
  await note(q, o.id, 'Sample order received automatically');
  await assign(q, o.id);
}

// Called often. Makes an order only when automatic orders are on and the next one is due.
export const autoOrder = () => tx(async (q) => {
  const [due] = await q(`UPDATE settings SET auto_left = auto_left - 1, auto_last = now()
    WHERE auto_left > 0 AND auto_last <= now() - make_interval(secs => $1) RETURNING id`, [EVERY_SECONDS]);
  if (!due) return;
  await lockAssignments(q);
  await sampleOrder(q);
});
