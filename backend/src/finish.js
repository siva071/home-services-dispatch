import { query, tx } from './db.js';
import { FREE_AFTER_MINUTES } from './sample.js';
import { assign, lockAssignments, note } from './assign.js';

const DUE = `status IN ('assigned','started') AND coalesce(assigned_at, created_at) <= now() - interval '${FREE_AFTER_MINUTES} minutes'`;

// Gives waiting orders to workers who have just become free, oldest first.
export async function giveWaitingOrders(q, workerIds) {
  const waiting = await q(`SELECT o.id FROM orders o
    WHERE o.status='unassigned' AND o.day >= (now() AT TIME ZONE 'Asia/Kolkata')::date
      AND EXISTS (SELECT 1 FROM worker_services ws JOIN workers w ON w.user_id=ws.worker_id AND w.online
        WHERE ws.service_id=o.service_id AND ws.worker_id = ANY($1) AND vendor_gets_orders(w.vendor_id)
          AND NOT EXISTS (SELECT 1 FROM orders x WHERE x.worker_id=w.user_id AND x.day=o.day AND x.slot=o.slot
            AND x.status IN ('offered','assigned','started')))
    ORDER BY o.id LIMIT 10 FOR UPDATE OF o`, [workerIds]);
  for (const o of waiting) {
    await q('UPDATE orders SET round=round+1 WHERE id=$1', [o.id]);
    await note(q, o.id, 'A worker is free again, searching');
    await assign(q, o.id);
  }
}

// Tries every worker for the waiting orders, after a switch that changes who may get orders.
export const giveWaitingToAnyone = async (q) =>
  giveWaitingOrders(q, (await q('SELECT user_id FROM workers WHERE NOT removed')).map((w) => w.user_id));

// Demo rule: a job is completed FREE_AFTER_MINUTES after it was assigned, and its worker is free again.
export async function finishJobs() {
  if (!(await query(`SELECT 1 FROM orders WHERE ${DUE} LIMIT 1`)).length) return;
  await tx(async (q) => {
    await lockAssignments(q);
    const done = await q(`UPDATE orders SET status='done', completed_at=now() WHERE ${DUE} RETURNING id, worker_id`);
    for (const o of done) await note(q, o.id, `Completed automatically after ${FREE_AFTER_MINUTES} minutes. The worker is free again.`);
    if (done.length) await giveWaitingOrders(q, done.map((o) => o.worker_id));
  });
}
