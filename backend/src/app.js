import express from 'express';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query, tx } from './db.js';
import { finishJobs, giveWaitingOrders } from './finish.js';
import { BASE_AREA, FREE_AFTER_MINUTES } from './sample.js';
import { AUTO_COUNT, autoOrder } from './auto.js';
import { Problem, assign, closeOffer, expireOffers, lockAssignments, lockOrder, note, reject } from './assign.js';

export const app = express();
app.use(helmet());
app.use(express.json({ limit: '20kb' }));

const SLOT_START = [9, 11, 14, 16];
const secret = () => process.env.JWT_SECRET;
const demo = () => process.env.DEMO_LOGIN === 'true';
const body = (schema, req) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) throw new Problem(400, r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  return r.data;
};
const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Problem(404, 'Not found');
  return n;
};
const role = (...roles) => async (req, _res, next) => {
  let userId;
  try {
    userId = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), secret(), { algorithms: ['HS256'] }).id;
  } catch { throw new Problem(401, 'Please log in'); }
  const [user] = await query('SELECT id, name, role FROM users WHERE id=$1', [userId]);
  if (!user) throw new Problem(401, 'Please log in');
  if (!roles.includes(user.role)) throw new Problem(403, 'Not allowed for this account');
  req.user = user;
  if (demo()) await finishJobs().then(autoOrder).catch((e) => console.error('Demo step failed:', e.message));
  await expireOffers();   // also checked here because serverless hosts have no background timer
  next();
};

// ---- Demo login ----
app.get('/api/demo-users', async (_req, res) => {
  if (!demo()) throw new Problem(404, 'Demo login is off');
  res.json(await query(`SELECT u.id, u.name, u.role, a.name AS area,
      (SELECT string_agg(s.name, ', ' ORDER BY s.id) FROM worker_services ws JOIN services s ON s.id = ws.service_id
        WHERE ws.worker_id = u.id) AS skills
    FROM users u LEFT JOIN workers w ON w.user_id = u.id LEFT JOIN areas a ON a.id = w.area_id ORDER BY u.id`));
});
app.post('/api/demo-login', async (req, res) => {
  if (!demo()) throw new Problem(404, 'Demo login is off');
  const { userId } = body(z.object({ userId: z.int().positive().max(2147483647) }), req);
  const [user] = await query('SELECT id, name, role FROM users WHERE id=$1', [userId]);
  if (!user) throw new Problem(404, 'User not found');
  res.json({ user, token: jwt.sign({ id: user.id }, secret(), { expiresIn: '12h' }) });
});

app.get('/api/catalog', async (_req, res) => {
  const [services, areas] = await Promise.all([
    query('SELECT * FROM services ORDER BY id'), query('SELECT id, name FROM areas ORDER BY name <> $1, name', [BASE_AREA])]);
  res.json({ services, areas });
});

// ---- Customer ----
const ORDER = `SELECT o.id, o.day, o.slot, o.price, o.status, o.stars, o.address, o.worker_id, o.created_at,
    s.name AS service, a.name AS area, c.name AS customer, c.phone AS customer_phone,
    wu.name AS worker, wu.phone AS worker_phone, w.rating AS worker_rating,
    greatest(0, ceil(extract(epoch FROM o.offer_expires_at - now())))::int AS seconds_left,
    CASE WHEN o.status IN ('assigned','started') THEN
      greatest(0, ceil(extract(epoch FROM coalesce(o.assigned_at, o.created_at) + interval '${FREE_AFTER_MINUTES} minutes' - now()) / 60))::int END AS free_in,
    (SELECT f.distance FROM offers f WHERE f.order_id=o.id AND f.worker_id=o.worker_id ORDER BY f.id DESC LIMIT 1) AS distance,
    (SELECT count(*)::int FROM offers f WHERE f.order_id=o.id AND f.round=o.round) AS asked
  FROM orders o JOIN services s ON s.id=o.service_id JOIN areas a ON a.id=o.area_id JOIN users c ON c.id=o.customer_id
  LEFT JOIN workers w ON w.user_id=o.worker_id LEFT JOIN users wu ON wu.id=o.worker_id`;

app.get('/api/orders', role('customer'), async (req, res) => {
  const rows = await query(`${ORDER} WHERE o.customer_id=$1 ORDER BY o.id DESC LIMIT 30`, [req.user.id]);
  // The worker's phone is shared only after they accept.
  res.json(rows.map((o) => (['assigned', 'started'].includes(o.status) ? o : { ...o, worker_phone: null })));
});

const newOrder = z.object({
  serviceId: z.int().positive().max(2147483647), areaId: z.int().positive().max(2147483647),
  address: z.string().trim().min(5).max(200), day: z.iso.date(), slot: z.int().min(0).max(3),
});
app.post('/api/orders', role('customer'), async (req, res) => {
  const b = body(newOrder, req);
  const start = new Date(`${b.day}T${String(SLOT_START[b.slot]).padStart(2, '0')}:00:00+05:30`);
  if (start <= new Date()) throw new Problem(400, 'That time has already passed');
  if (start - new Date() > 31 * 864e5) throw new Problem(400, 'Choose a day within the next month');
  const orderId = await tx(async (q) => {
    await lockAssignments(q);
    const [o] = await q(`INSERT INTO orders (customer_id, service_id, area_id, address, day, slot, price)
      SELECT $1, s.id, a.id, $4, $5, $6, s.price FROM services s, areas a WHERE s.id=$2 AND a.id=$3 RETURNING id`,
      [req.user.id, b.serviceId, b.areaId, b.address, b.day, b.slot]);
    if (!o) throw new Problem(400, 'Unknown service or area');
    await note(q, o.id, 'Order received');
    await assign(q, o.id);                      // <- automatic assignment happens here
    return o.id;
  });
  res.status(201).json({ id: orderId });
});
app.post('/api/orders/:id/cancel', role('customer'), async (req, res) => {
  await tx(async (q) => {
    const o = await lockOrder(q, id(req));
    if (o.customer_id !== req.user.id) throw new Problem(404, 'Order not found');
    if (!['offered', 'assigned', 'unassigned'].includes(o.status)) throw new Problem(409, 'This order can no longer be cancelled');
    await closeOffer(q, o.id, 'cancelled');
    await q(`UPDATE orders SET status='cancelled', worker_id=NULL, offer_expires_at=NULL WHERE id=$1`, [o.id]);
    await note(q, o.id, 'Cancelled by customer');
  });
  res.json({ ok: true });
});
app.post('/api/orders/:id/rate', role('customer'), async (req, res) => {
  const { stars } = body(z.object({ stars: z.int().min(1).max(5) }), req);
  await tx(async (q) => {
    const o = await lockOrder(q, id(req));
    if (o.customer_id !== req.user.id) throw new Problem(404, 'Order not found');
    if (o.status !== 'done' || o.stars) throw new Problem(409, 'This order cannot be rated');
    await q('UPDATE orders SET stars=$2 WHERE id=$1', [o.id, stars]);
    // The starting rating counts as five reviews, so one review cannot swing it too far.
    await q(`UPDATE workers w SET rating = (w.base_rating * 5 + r.total) / (5 + r.n)
      FROM (SELECT sum(stars) AS total, count(*) AS n FROM orders WHERE worker_id=$1 AND stars IS NOT NULL) r
      WHERE w.user_id=$1`, [o.worker_id]);
  });
  res.json({ ok: true });
});

// ---- Worker ----
app.get('/api/worker', role('worker'), async (req, res) => {
  const [me] = await query('SELECT w.online, w.rating, a.name AS area FROM workers w JOIN areas a ON a.id=w.area_id WHERE w.user_id=$1', [req.user.id]);
  const jobs = await query(`${ORDER} WHERE o.worker_id=$1 AND o.status<>'cancelled' ORDER BY o.day, o.slot, o.id LIMIT 100`, [req.user.id]);
  // Address and phone are shared only after the worker accepts.
  res.json({ ...me, demo: demo(), name: req.user.name, jobs: jobs.map((o) => (o.status === 'offered' ? { ...o, address: null, customer_phone: null } : o)) });
});
app.post('/api/worker/online', role('worker'), async (req, res) => {
  const { online } = body(z.object({ online: z.boolean() }), req);
  await query('UPDATE workers SET online=$2 WHERE user_id=$1', [req.user.id, online]);
  res.json({ ok: true });
});
const move = (from, to, text) => async (req, res) => {
  await tx(async (q) => {
    if (to === 'done') await lockAssignments(q);
    const o = await lockOrder(q, id(req));
    if (o.worker_id !== req.user.id || o.status !== from) throw new Problem(409, 'This job has changed. Refresh and try again.');
    if (from === 'offered' && o.offer_expires_at <= new Date()) throw new Problem(409, 'Time ran out for this request');
    await q(`UPDATE orders SET status=$2, offer_expires_at=NULL,
      assigned_at = CASE WHEN $2 = 'assigned' THEN now() ELSE assigned_at END WHERE id=$1`, [o.id, to]);
    if (to === 'assigned') await closeOffer(q, o.id, 'accepted');
    await note(q, o.id, `${req.user.name} ${text}`);
    if (to === 'done') await giveWaitingOrders(q, [req.user.id]);
  });
  res.json({ ok: true });
};
app.post('/api/jobs/:id/accept', role('worker'), move('offered', 'assigned', 'accepted'));
app.post('/api/jobs/:id/start', role('worker'), move('assigned', 'started', 'started the job'));
app.post('/api/jobs/:id/done', role('worker'), move('started', 'done', 'completed the job'));
app.post('/api/jobs/:id/reject', role('worker'), async (req, res) => {
  await reject(id(req), req.user.id);
  res.json({ ok: true });
});

// ---- Admin ----
app.get('/api/admin', role('admin'), async (_req, res) => {
  const [orders, workers, settings, counts] = await Promise.all([
    query(`SELECT o.*, (SELECT json_agg(json_build_object('note', e.note, 'at', e.at) ORDER BY e.id) FROM order_events e WHERE e.order_id=o.id) AS events
           FROM (${ORDER}) o ORDER BY (o.status='unassigned') DESC, o.id DESC LIMIT 100`),
    query(`SELECT u.id, u.name, u.phone, w.online, w.rating, a.name AS area,
             ARRAY(SELECT s.name FROM worker_services ws JOIN services s ON s.id=ws.service_id WHERE ws.worker_id=u.id ORDER BY s.id) AS skills,
             (SELECT count(*)::int FROM orders x WHERE x.worker_id=u.id AND x.status IN ('offered','assigned','started')) AS load
           FROM workers w JOIN users u ON u.id=w.user_id JOIN areas a ON a.id=w.area_id ORDER BY u.name`),
    query(`SELECT w_distance, w_load, w_rating, offer_seconds, auto_accept, auto_left, auto_gap,
      greatest(0, ceil(extract(epoch FROM auto_next - now())))::int AS auto_in FROM settings`),
    query('SELECT status, count(*)::int AS n FROM orders GROUP BY status'),
  ]);
  res.json({ orders, workers, settings: { ...settings[0] }, demo: demo(), counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) });
});
const weight = z.int().min(0).max(10);
app.put('/api/admin/settings', role('admin'), async (req, res) => {
  const s = body(z.object({ w_distance: weight, w_load: weight, w_rating: weight, offer_seconds: z.int().min(10).max(600), auto_accept: z.boolean() }), req);
  await query('UPDATE settings SET w_distance=$1, w_load=$2, w_rating=$3, offer_seconds=$4, auto_accept=$5',
    [s.w_distance, s.w_load, s.w_rating, s.offer_seconds, s.auto_accept]);
  res.json({ ok: true });
});
app.post('/api/admin/auto-orders', role('admin'), async (req, res) => {
  if (!demo()) throw new Problem(404, 'Automatic sample orders work only in demo mode');
  const { on, gap } = body(z.object({ on: z.boolean(), gap: z.union([z.literal(6), z.literal(300)]).default(300) }), req);
  await query(`UPDATE settings SET auto_left=$1, auto_gap=$2, auto_next=now()`, [on ? AUTO_COUNT : 0, gap]);
  res.json({ ok: true });
});
app.post('/api/admin/orders/:id/retry', role('admin'), async (req, res) => {
  await tx(async (q) => {
    await lockAssignments(q);
    const o = await lockOrder(q, id(req));
    if (o.status !== 'unassigned') throw new Problem(409, 'This order already has a worker');
    await q('UPDATE orders SET round=round+1 WHERE id=$1', [o.id]);
    await note(q, o.id, 'Admin restarted the search');
    await assign(q, o.id);
  });
  res.json({ ok: true });
});
app.post('/api/admin/orders/:id/assign', role('admin'), async (req, res) => {
  const { workerId } = body(z.object({ workerId: z.int().positive().max(2147483647) }), req);
  await tx(async (q) => {
    await lockAssignments(q);
    const o = await lockOrder(q, id(req));
    if (o.status !== 'unassigned') throw new Problem(409, 'This order already has a worker');
    const [w] = await q(`SELECT u.name FROM worker_services ws JOIN users u ON u.id=ws.worker_id
      WHERE ws.worker_id=$1 AND ws.service_id=$2`, [workerId, o.service_id]);
    if (!w) throw new Problem(400, 'This worker does not do that service');
    await q(`UPDATE orders SET status='assigned', worker_id=$2, assigned_at=now() WHERE id=$1`, [o.id, workerId]);
    await note(q, o.id, `Admin assigned ${w.name}`);
  });
  res.json({ ok: true });
});

app.use((_req, _res, next) => next(new Problem(404, 'Not found')));
app.use((err, _req, res, _next) => {
  if (err.code === '23505' && err.constraint === 'one_job_per_slot') err = new Problem(409, 'That worker is busy at this time');
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
});
