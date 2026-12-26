import { tx, query } from './db.js';

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const note = (q, orderId, text) =>
  q('INSERT INTO order_events (order_id, note) VALUES ($1,$2)', [orderId, text]);

// Only one assignment runs at a time, so two orders can never pick the same worker at once.
export const lockAssignments = (q) => q('SELECT pg_advisory_xact_lock(4101)');

export async function lockOrder(q, id) {
  const [order] = await q('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
  if (!order) throw new Problem(404, 'Order not found');
  return order;
}

// Workers who have the skill, are online (and so is their vendor), are free in that slot and were not asked
// already, best score first. Distance is a straight line between area centres in km, plus a
// DUMMY 0.4 to 2.8 km so that two people in one area are not "0 km" apart. For real use, store
// each person's location and remove the dummy part.
const RANK = `
  WITH c AS (
    SELECT w.user_id AS id, u.name, w.rating,
      2 * 6371 * asin(least(1, sqrt(
        power(sin(radians(wa.lat - oa.lat) / 2), 2) +
        cos(radians(oa.lat)) * cos(radians(wa.lat)) * power(sin(radians(wa.lng - oa.lng) / 2), 2)
      ))) + 0.4 + ((hashint4(o.id * 1000 + w.user_id)::bigint & 1023) % 25) / 10.0 AS km,
      (SELECT count(*)::int FROM orders x
        WHERE x.worker_id = w.user_id AND x.status IN ('offered','assigned','started')) AS load
    FROM orders o
    JOIN areas oa ON oa.id = o.area_id
    JOIN worker_services ws ON ws.service_id = o.service_id
    JOIN workers w ON w.user_id = ws.worker_id AND w.online
    JOIN users u ON u.id = w.user_id
    LEFT JOIN users ve ON ve.id = w.vendor_id
    JOIN areas wa ON wa.id = w.area_id
    WHERE o.id = $1 AND ($2::int IS NULL OR w.vendor_id = $2)
      AND ve.vendor_online IS NOT FALSE
      AND NOT EXISTS (SELECT 1 FROM offers f
        WHERE f.order_id = o.id AND f.round = o.round AND f.worker_id = w.user_id)
      AND NOT EXISTS (SELECT 1 FROM orders x
        WHERE x.worker_id = w.user_id AND x.day = o.day AND x.slot = o.slot
          AND x.status IN ('offered','assigned','started'))
  )
  SELECT c.id, c.name, c.km, c.load, round(100 * (
      s.w_distance * greatest(0, 1 - c.km / 20) +
      s.w_load     * greatest(0, 1 - c.load / 4.0) +
      s.w_rating   * greatest(0, (c.rating - 3) / 2)
    ) / greatest(1, s.w_distance + s.w_load + s.w_rating))::int AS score
  FROM c, settings s
  ORDER BY score DESC, km, id LIMIT 1`;

// Picks the best worker for an order. Call inside a transaction after lockAssignments().
// Demo orders may name a vendor to try first. Real orders always go to the best worker of any vendor.
export async function assign(q, orderId, vendorFirst = null) {
  let best;
  if (vendorFirst) [best] = await q(RANK, [orderId, vendorFirst]);
  if (!best) [best] = await q(RANK, [orderId, null]);
  if (!best) {
    await q(`UPDATE orders SET status='unassigned', worker_id=NULL, offer_expires_at=NULL WHERE id=$1`, [orderId]);
    await note(q, orderId, 'No free worker left. Sent to admin.');
    return;
  }
  const [set] = await q('SELECT offer_seconds, auto_accept FROM settings');
  await q(`UPDATE orders SET status=$3, worker_id=$2, assigned_at = CASE WHEN $3 = 'assigned' THEN now() END,
             offer_expires_at = CASE WHEN $3 = 'offered' THEN now() + make_interval(secs => $4) END
           WHERE id=$1`,
    [orderId, best.id, set.auto_accept ? 'assigned' : 'offered', set.offer_seconds]);
  await q(`INSERT INTO offers (order_id, worker_id, round, score, distance, result)
           SELECT id, $2, round, $3, $4, $5 FROM orders WHERE id = $1`,
    [orderId, best.id, best.score, best.km, set.auto_accept ? 'accepted' : 'pending']);
  await note(q, orderId, set.auto_accept ? `Assigned to ${best.name}` : `Offered to ${best.name}`);
}

export const closeOffer = (q, orderId, result) =>
  q(`UPDATE offers SET result=$2 WHERE order_id=$1 AND result='pending'`, [orderId, result]);

export const reject = (orderId, workerId) => tx(async (q) => {
  await lockAssignments(q);
  const o = await lockOrder(q, orderId);
  if (o.worker_id !== workerId || o.status !== 'offered') throw new Problem(409, 'This request is no longer yours');
  await closeOffer(q, orderId, 'rejected');
  await note(q, orderId, 'Worker rejected');
  await assign(q, orderId);
});

// Moves every request that ran out of time to the next worker.
export async function expireOffers() {
  const late = await query(`SELECT id FROM orders WHERE status='offered' AND offer_expires_at <= now()`);
  for (const { id } of late) {
    await tx(async (q) => {
      await lockAssignments(q);
      const [still] = await q(
        `SELECT id FROM orders WHERE id=$1 AND status='offered' AND offer_expires_at <= now() FOR UPDATE`, [id]);
      if (!still) return;
      await closeOffer(q, id, 'expired');
      await note(q, id, 'Worker did not respond in time');
      await assign(q, id);
    });
  }
}
