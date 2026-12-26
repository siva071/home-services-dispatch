import { query, tx } from './db.js';
import { BASE_AREA } from './sample.js';
import { assign, lockAssignments, note } from './assign.js';

export const AUTO_COUNT = 100;     // demo orders per start, so a forgotten tab cannot fill the database

// Places one random order for one of the customers and assigns it, the same way a real order is assigned.
// If a vendor has the vendor app open, the order is for a service of theirs and goes to their workers first.
async function demoOrder(q, vendor) {
  const [s] = await q(`SELECT id, price FROM services
    ORDER BY EXISTS (SELECT 1 FROM worker_services ws JOIN workers w ON w.user_id=ws.worker_id
      WHERE ws.service_id=services.id AND w.vendor_id=$1 AND w.online) DESC, random() LIMIT 1`, [vendor]);
  // A random time in the next 6 days, at which a suitable worker is free if there is any.
  const [t] = await q(`SELECT t.day, t.slot FROM (
      SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date + d AS day, slot FROM generate_series(1, 6) d, generate_series(0, 3) slot) t
    ORDER BY EXISTS (SELECT 1 FROM workers w JOIN worker_services ws ON ws.worker_id=w.user_id AND ws.service_id=$1
      WHERE w.online AND vendor_gets_orders(w.vendor_id) AND ($2::int IS NULL OR w.vendor_id=$2)
        AND NOT EXISTS (SELECT 1 FROM orders x WHERE x.worker_id=w.user_id AND x.day=t.day AND x.slot=t.slot
          AND x.status IN ('offered','assigned','started'))) DESC, random() LIMIT 1`, [s.id, vendor]);
  const [o] = await q(`INSERT INTO orders (customer_id, service_id, area_id, address, day, slot, price)
    SELECT c.id, $2, a.id, 'Sample address', $3, $4, $5
    FROM (SELECT id FROM users WHERE role='customer' AND name <> 'Sample customer' ORDER BY random() LIMIT 1) c,
         (SELECT id FROM areas WHERE name=$1) a
    RETURNING id`, [BASE_AREA, s.id, t.day, t.slot, s.price]);
  if (!o) return;
  await note(q, o.id, 'Automatic demo order received');
  await assign(q, o.id, vendor);
}

// Called often. Places an order only when automatic orders are on and the next one is due.
// With a 5 minute gap, the next one comes after a random 1 to 5 minutes. Short gaps are exact.
export const autoOrder = () => tx(async (q) => {
  const [due] = await q(`UPDATE settings SET auto_left = auto_left - 1,
      auto_next = now() + make_interval(secs => CASE WHEN auto_gap > 60 THEN 60 + random() * (auto_gap - 60) ELSE auto_gap END)
    WHERE auto_left > 0 AND auto_next <= now() RETURNING CASE WHEN auto_vendor_seen > now() - interval '20 seconds'
      AND EXISTS (SELECT 1 FROM users v WHERE v.id = auto_vendor AND v.vendor_online AND NOT v.removed) THEN auto_vendor END AS vendor`);
  if (!due) return;
  await lockAssignments(q);
  await demoOrder(q, due.vendor);
});

// Called on every request from the vendor app. When a vendor has just opened it (nothing from them for a
// minute), an order is due at once, and stopped demo orders start again. If the admin presses Stop while
// the vendor app is open, they stay stopped.
export async function vendorSeen(vendorId) {
  const opened = await query(`UPDATE users SET vendor_seen=now() WHERE id=$1
    AND (vendor_seen IS NULL OR vendor_seen < now() - interval '60 seconds') RETURNING id`, [vendorId]);
  if (opened.length) {
    await query(`UPDATE settings SET auto_vendor=$1, auto_vendor_seen=now(), auto_next=now(),
      auto_gap = CASE WHEN auto_left = 0 THEN 300 ELSE auto_gap END,
      auto_left = CASE WHEN auto_left = 0 THEN $2 ELSE auto_left END WHERE auto_start`, [vendorId, AUTO_COUNT]);
  } else {
    await query(`UPDATE users SET vendor_seen=now() WHERE id=$1 AND vendor_seen < now() - interval '5 seconds'`, [vendorId]);
  }
  await query(`UPDATE settings SET auto_vendor=$1, auto_vendor_seen=now()
    WHERE auto_vendor IS DISTINCT FROM $1 OR auto_vendor_seen IS NULL OR auto_vendor_seen < now() - interval '5 seconds'`, [vendorId]);
}
