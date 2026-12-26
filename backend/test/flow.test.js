// Needs an EMPTY test database: TEST_DATABASE_URL=postgres://... npm test
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = 'test-only-secret-test-only-secret-00';
process.env.DEMO_LOGIN = 'true';
if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty test database');
const { pool, query } = await import('../src/db.js');
const { prepareDatabase } = await import('../src/seed.js');
const { expireOffers } = await import('../src/assign.js');
const { app } = await import('../src/app.js');

let server, users, cat, asha, admin;
const call = async (token, path, data, method = data === undefined ? 'GET' : 'POST') => {
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: data === undefined ? undefined : JSON.stringify(data) });
  return { status: r.status, body: await r.json() };
};
const login = async (name) => (await call('', '/demo-login', { userId: users.find((u) => u.name === name).id })).body.token;
const day = (n) => new Date(Date.now() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
const book = async (service, area, n, slot = 0, token = asha) => call(token, '/orders', {
  serviceId: cat.services.find((s) => s.name === service).id, areaId: cat.areas.find((a) => a.name === area).id,
  address: '12 Test Street', day: day(n), slot });
const order = async (id) => (await call(admin, '/admin')).body.orders.find((o) => o.id === id);

before(async () => {
  assert.equal(await prepareDatabase(), true, 'the test database must be empty');
  server = app.listen(0); await new Promise((r) => server.once('listening', r));
  users = (await call('', '/demo-users')).body; cat = (await call('', '/catalog')).body;
  asha = await login('Asha Rao'); admin = await login('Admin');
  await query('UPDATE settings SET auto_left=0, auto_start=false');   // no surprise orders during the tests
  assert.equal((await call(admin, '/admin')).body.settings.auto_accept, true);
  await query('UPDATE settings SET auto_accept=false');   // the first tests cover accept and reject
});
after(async () => { server.close(); await pool.end(); });

test('nearest worker is asked, a rejection moves to the next, then the job is finished and rated', async () => {
  const { body: { id } } = await book('Plumbing', 'Kammanahalli', 2);
  assert.equal((await order(id)).worker, 'Ravi Kumar');
  const km = (await order(id)).distance; assert.ok(km >= 0.4 && km <= 2.8);   // same area, dummy distance
  const ravi = await login('Ravi Kumar');
  assert.equal((await call(ravi, '/worker')).body.jobs[0].address, null);
  assert.equal((await call(ravi, `/jobs/${id}/reject`, {})).status, 200);
  const next = (await order(id)).worker; assert.notEqual(next, 'Ravi Kumar');
  assert.equal((await call(ravi, `/jobs/${id}/accept`, {})).status, 409);
  const t = await login(next);
  for (const step of ['accept', 'start', 'done']) assert.equal((await call(t, `/jobs/${id}/${step}`, {})).status, 200);
  assert.equal((await call(asha, `/orders/${id}/rate`, { stars: 5 })).status, 200);
  assert.equal((await call(asha, `/orders/${id}/rate`, { stars: 1 })).status, 409);
});

test('no reply in time moves on, and the last one goes to the admin', async () => {
  const { body: { id } } = await book('Painting', 'Hebbal', 3);
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    seen.add((await order(id)).worker);
    await query(`UPDATE orders SET offer_expires_at = now() - interval '1 second' WHERE id=$1`, [id]);
    await expireOffers();
  }
  assert.equal(seen.size, 3);
  assert.equal((await order(id)).status, 'unassigned');
  assert.equal((await call(admin, `/admin/orders/${id}/retry`, {})).status, 200);
  assert.equal((await order(id)).status, 'offered');
  assert.equal((await call(asha, `/orders/${id}/cancel`, {})).status, 200);
});

test('ten orders at once never double-book a worker', async () => {
  const made = await Promise.all(Array.from({ length: 10 }, () => book('Home cleaning', 'Koramangala', 4)));
  assert.ok(made.every((m) => m.status === 201));
  const got = await Promise.all(made.map((m) => order(m.body.id)));
  const busy = got.filter((o) => o.status === 'offered').map((o) => o.worker);
  assert.equal(busy.length, 3); assert.equal(new Set(busy).size, 3);
  const open = got.find((o) => o.status === 'unassigned');
  const lakshmi = users.find((u) => u.name === 'Lakshmi Devi').id;
  assert.equal((await call(admin, `/admin/orders/${open.id}/assign`, { workerId: lakshmi })).status, 409);
});

test('accounts cannot use each other\'s screens or orders', async () => {
  const { body: { id } } = await book('Electrical', 'Hebbal', 5);
  assert.equal((await call(asha, '/admin')).status, 403);
  assert.equal((await call('bad', '/orders')).status, 401);
  assert.equal((await call(await login('Vikram Shah'), `/orders/${id}/cancel`, {})).status, 404);
  assert.equal((await book('Electrical', 'Hebbal', -1)).status, 400);
});

test('auto accept assigns at once', async () => {
  const s = { w_distance: 5, w_load: 3, w_rating: 2, offer_seconds: 60, auto_accept: true };
  assert.equal((await call(admin, '/admin/settings', s, 'PUT')).status, 200);
  const { body: { id } } = await book('AC repair', 'Whitefield', 6);
  assert.equal((await order(id)).status, 'assigned');
});

test('customer orders arrive one at a time within 5 minutes, go to a related worker, and stop', async () => {
  assert.equal((await call(asha, '/admin/auto-orders', { on: true })).status, 403);
  await call(admin, '/admin/auto-orders', { on: true });
  const before = (await query('SELECT count(*)::int AS n FROM orders'))[0].n;
  await Promise.all([1, 2, 3, 4].map(() => call(admin, '/admin')));      // many screens, still one order
  const { orders, settings, workers } = (await call(admin, '/admin')).body;
  assert.equal(orders.length, before + 1); assert.equal(settings.auto_left, 99);
  assert.ok(settings.auto_in > 50 && settings.auto_in <= 300);
  const made = orders.find((o) => o.address === 'Sample address');
  assert.equal(made.area, 'Kalyan Nagar'); assert.equal(cat.areas[0].name, 'Kalyan Nagar');
  assert.ok(['Asha Rao', 'Vikram Shah'].includes(made.customer)); assert.equal(made.status, 'assigned');
  assert.ok(workers.find((w) => w.name === made.worker).skills.includes(made.service));
  await query('UPDATE settings SET auto_next=now()');
  assert.equal((await call(admin, '/admin')).body.orders.length, before + 2);
  await call(admin, '/admin/auto-orders', { on: false });
  assert.equal((await call(admin, '/admin')).body.orders.length, before + 2);
});

test('after 5 minutes the job is completed, the worker is free, and a waiting order gets that worker', async () => {
  const made = [];
  for (let i = 0; i < 4; i++) made.push((await book('Home cleaning', 'Kalyan Nagar', 7)).body.id);   // 3 cleaners, 4 orders
  assert.deepEqual((await Promise.all(made.map(order))).map((o) => o.status), ['assigned', 'assigned', 'assigned', 'unassigned']);
  const first = await order(made[0]);
  assert.equal(first.free_in, 5);
  await query(`UPDATE orders SET assigned_at = now() - interval '4 minutes' WHERE id=$1`, [made[0]]);
  assert.equal((await order(made[0])).status, 'assigned');
  await query(`UPDATE orders SET assigned_at = now() - interval '6 minutes' WHERE id=$1`, [made[0]]);
  assert.equal((await order(made[0])).status, 'done');
  const waiting = await order(made[3]);
  assert.equal(waiting.status, 'assigned'); assert.equal(waiting.worker, first.worker);
});

test('vendors see only their own workers and orders, and a new vendor can add a worker who gets orders', async () => {
  const quick = await login('QuickFix Repairs');
  const mine = (await call(quick, '/vendor')).body;
  assert.equal(mine.workers.length, 4); assert.ok(mine.orders.length > 0);
  assert.ok(mine.orders.every((o) => o.vendor === 'QuickFix Repairs' && o.address === null && o.customer_phone === null));
  const lakshmi = users.find((u) => u.name === 'Lakshmi Devi').id;
  assert.equal((await call(quick, `/vendor/workers/${lakshmi}/online`, { online: false })).status, 404);
  assert.equal((await call(quick, '/admin/vendors', { name: 'Nope' })).status, 403);

  const { body: { id: vendorId }, status } = await call(admin, '/admin/vendors', { name: 'Test Vendor' });
  assert.equal(status, 201);
  assert.equal((await call(admin, '/admin/vendors', { name: 'test vendor' })).status, 409);
  const mineToo = (await call('', '/demo-login', { userId: vendorId })).body.token;
  const paint = cat.services.find((s) => s.name === 'Painting').id;
  assert.equal((await call(mineToo, '/vendor/workers', { name: 'New Painter', areaId: cat.areas[0].id, serviceIds: [] })).status, 400);
  for (let i = 0; i < 4; i++) await book('Painting', 'Kalyan Nagar', 6, 3);          // 3 painters, so the 4th waits
  assert.equal((await call(mineToo, '/vendor/workers', { name: 'New Painter', areaId: cat.areas[0].id, serviceIds: [paint] })).status, 201);
  const now = (await call(mineToo, '/vendor')).body;
  assert.equal(now.orders.length, 1); assert.equal(now.orders[0].worker, 'New Painter');
});

test('the admin can add a worker to a vendor and take a worker offline', async () => {
  const vendorId = (await call(admin, '/admin')).body.vendors.find((v) => v.name === 'CleanNest Services').id;
  const b = { name: 'New Cleaner', vendorId, areaId: cat.areas[0].id, serviceIds: [cat.services[0].id] };
  assert.equal((await call(asha, '/admin/workers', b)).status, 403);
  assert.equal((await call(admin, '/admin/workers', { ...b, vendorId: 1 })).status, 400);
  const made = await call(admin, '/admin/workers', b); assert.equal(made.status, 201);
  assert.equal((await call(admin, `/admin/workers/${made.body.id}/online`, { online: false })).status, 200);
  const w = (await call(admin, '/admin')).body.workers.find((x) => x.name === 'New Cleaner');
  assert.equal(w.vendor, 'CleanNest Services'); assert.equal(w.online, false);
});

test('vendor app: sign up, manage workers, move a job, see earnings', async () => {
  const up = await call('', '/demo-vendor', { name: 'Moving Vendor' }); assert.equal(up.status, 201);
  const v = up.body.token, plumb = cat.services.find((s) => s.name === 'Plumbing').id, area = cat.areas[0].id;
  assert.equal((await call('', '/demo-vendor', { name: 'moving vendor' })).status, 409);
  const add = async (name) => (await call(v, '/vendor/workers', { name, areaId: area, serviceIds: [plumb] })).body.id;
  const a = await add('Plumber A'), b = await add('Plumber B');
  await query('UPDATE workers SET online = (user_id = $1)', [a]);
  const { body: { id: oid } } = await book('Plumbing', 'Kalyan Nagar', 9, 1);
  await query('UPDATE workers SET online = NOT removed');
  assert.equal((await order(oid)).worker, 'Plumber A');
  assert.equal((await call(v, `/vendor/workers/${a}`, {}, 'DELETE')).status, 409);                       // busy
  const quick = await login('QuickFix Repairs'), ravi = users.find((u) => u.name === 'Ravi Kumar').id;
  assert.equal((await call(quick, `/vendor/orders/${oid}/worker`, { workerId: ravi })).status, 404);     // not theirs
  assert.equal((await call(v, `/vendor/orders/${oid}/worker`, { workerId: ravi })).status, 400);         // not their worker
  assert.equal((await call(v, `/vendor/orders/${oid}/worker`, { workerId: b })).status, 200);
  assert.equal((await order(oid)).worker, 'Plumber B');
  assert.equal((await call(v, `/vendor/workers/${a}`, { name: 'Plumber Z', areaId: area, serviceIds: [plumb] }, 'PUT')).status, 200);
  assert.equal((await call(quick, `/vendor/workers/${a}`, {}, 'DELETE')).status, 404);
  assert.equal((await call(v, `/vendor/workers/${a}`, {}, 'DELETE')).status, 200);
  await query(`UPDATE orders SET assigned_at = now() - interval '6 minutes' WHERE id=$1`, [oid]);
  const { workers, totals, earnings } = (await call(v, '/vendor')).body;
  assert.deepEqual(workers.map((w) => w.name), ['Plumber B']);
  assert.equal(totals.value, 299); assert.equal(earnings.days.length, 7); assert.equal(earnings.days[6].value, 299);
  assert.deepEqual(earnings.byWorker, [{ name: 'Plumber B', jobs: 1, value: 299 }]);
});

test('demo orders go to the vendor who has the vendor app open, and only while it is open', async () => {
  const { token: v, user } = (await call('', '/demo-vendor', { name: 'Solo Vendor' })).body;
  await call(v, '/vendor/workers', { name: 'Solo Cleaner', areaId: cat.areas[0].id, serviceIds: [cat.services[0].id] });
  assert.equal((await call(v, '/admin/auto-orders', { on: true })).status, 403);
  const had = (await call(v, '/vendor')).body.orders.length;                       // may include an older waiting order
  assert.equal((await call(admin, '/admin/auto-orders', { on: true })).status, 200);
  const mine = (await call(v, '/vendor')).body;
  assert.equal(mine.orders.length, had + 1);
  assert.equal(mine.orders[0].worker, 'Solo Cleaner'); assert.equal(mine.orders[0].service, 'Home cleaning');
  await query(`UPDATE settings SET auto_vendor_seen = now() - interval '1 minute', auto_next = now()`);
  const seen = await query('SELECT count(*)::int AS n FROM orders'); await call(admin, '/admin');
  assert.equal((await query('SELECT count(*)::int AS n FROM orders'))[0].n, seen[0].n + 1);
  assert.equal((await query('SELECT auto_vendor AS id FROM settings'))[0].id, user.id);
  await call(admin, '/admin/auto-orders', { on: false });
});

test('the admin sees the same totals for a vendor as the vendor does', async () => {
  const t = (await call(await login('QuickFix Repairs'), '/vendor')).body;
  const { vendors, workers } = (await call(admin, '/admin')).body, v = vendors.find((x) => x.name === 'QuickFix Repairs');
  assert.ok(v.done > 0);
  assert.deepEqual([v.team, v.active, v.done, v.value, v.today, v.stars], [t.workers.length, t.totals.active, t.totals.done, t.totals.value, t.earnings.days[6].value, t.totals.stars]);
  assert.equal(workers.filter((w) => w.vendor_id === v.id).length, v.team);
});

test('removing a vendor moves its waiting jobs to other vendors, keeps started jobs, and ends its login', async () => {
  const { token: v, user } = (await call('', '/demo-vendor', { name: 'Leaving Vendor' })).body;
  const w = (await call(v, '/vendor/workers', { name: 'Leaving Plumber', areaId: cat.areas[0].id, serviceIds: [cat.services.find((s) => s.name === 'Plumbing').id] })).body.id;
  const off = await query('UPDATE workers SET online=false WHERE online AND user_id<>$1 RETURNING user_id', [w]);
  const a = (await book('Plumbing', 'Kalyan Nagar', 11, 0)).body.id, b = (await book('Plumbing', 'Kalyan Nagar', 11, 1)).body.id;
  assert.equal((await order(a)).vendor, 'Leaving Vendor');
  await query('UPDATE workers SET online=true WHERE user_id = ANY($1)', [off.map((x) => x.user_id)]);
  const wt = (await call('', '/demo-login', { userId: w })).body.token;
  assert.equal((await call(wt, `/jobs/${b}/start`, {})).status, 200);
  assert.equal((await call(v, `/admin/vendors/${user.id}`, {}, 'DELETE')).status, 403);
  const gone = await call(admin, `/admin/vendors/${user.id}`, {}, 'DELETE');
  assert.equal(gone.status, 200); assert.equal(gone.body.moved, 1);
  const moved = await order(a);
  assert.equal(moved.status, 'assigned'); assert.notEqual(moved.vendor, 'Leaving Vendor');
  assert.equal((await order(b)).worker, 'Leaving Plumber');
  assert.equal((await call(v, '/vendor')).status, 401);
  assert.ok(!(await call(admin, '/admin')).body.vendors.some((x) => x.id === user.id));
  assert.equal((await call(admin, `/admin/vendors/${user.id}`, {}, 'DELETE')).status, 404);
});

test('only online vendors get orders, and going online picks up waiting ones', async () => {
  const { token: v, user } = (await call('', '/demo-vendor', { name: 'Switch Vendor' })).body;
  const w = (await call(v, '/vendor/workers', { name: 'Switch Plumber', areaId: cat.areas[0].id, serviceIds: [cat.services.find((s) => s.name === 'Plumbing').id] })).body.id;
  const off = await query('UPDATE workers SET online=false WHERE online AND user_id<>$1 RETURNING user_id', [w]);
  assert.equal((await call(v, '/vendor/online', { online: false })).status, 200);
  assert.equal((await call(v, '/vendor')).body.online, false);
  const { body: { id: oid } } = await book('Plumbing', 'Kalyan Nagar', 12, 2);
  assert.equal((await order(oid)).status, 'unassigned');
  assert.equal((await call(v, `/admin/vendors/${user.id}/online`, { online: true })).status, 403);
  assert.equal((await call(admin, `/admin/vendors/${user.id}/online`, { online: true })).status, 200);
  assert.equal((await order(oid)).worker, 'Switch Plumber');
  assert.equal((await call(v, '/vendor/online', { online: false })).status, 200);
  assert.equal((await order(oid)).worker, 'Switch Plumber');                                  // keeps the job it has
  await query('UPDATE workers SET online=true WHERE user_id = ANY($1)', [off.map((x) => x.user_id)]);
});

test('opening the vendor app starts orders by itself, once, and the admin can still stop them', async () => {
  await query('UPDATE settings SET auto_start=true, auto_left=0');
  const { token: v } = (await call('', '/demo-vendor', { name: 'Fresh Vendor' })).body;
  await call(v, '/vendor/workers', { name: 'Fresh Painter', areaId: cat.areas[0].id, serviceIds: [cat.services.find((s) => s.name === 'Painting').id] });
  const first = (await call(v, '/vendor')).body.orders.filter((o) => o.worker === 'Fresh Painter').length;
  assert.ok(first >= 1);
  await call(v, '/vendor'); assert.equal((await call(v, '/vendor')).body.orders.length, first);       // not on every refresh
  assert.ok((await call(admin, '/admin')).body.settings.auto_left > 0);
  await call(admin, '/admin/auto-orders', { on: false });
  await call(v, '/vendor'); assert.equal((await call(admin, '/admin')).body.settings.auto_left, 0);
  await query('UPDATE settings SET auto_start=false');
});

test('all vendors offline: orders go directly to workers, or wait for the admin if that is off', async () => {
  const rules = { w_distance: 5, w_load: 3, w_rating: 2, offer_seconds: 60, auto_accept: true };
  await call(admin, '/admin/settings', { ...rules, direct_when_offline: false }, 'PUT');
  await query("UPDATE users SET vendor_online=false WHERE role='vendor'");
  const { body: { id: a } } = await book('Carpentry', 'Kalyan Nagar', 14, 0);
  assert.equal((await order(a)).status, 'unassigned');
  assert.equal((await call(admin, '/admin')).body.settings.all_offline, true);
  const able = (await call(admin, '/admin')).body.workers.filter((w) => w.skills.includes('Carpentry'));
  assert.equal((await call(admin, `/admin/orders/${a}/assign`, { workerId: able[0].id })).status, 200);         // by hand
  assert.equal((await call(admin, `/admin/orders/${a}/assign`, { workerId: able[1].id })).status, 200);         // change it
  assert.equal((await order(a)).worker, able[1].name);
  const { body: { id: b } } = await book('Carpentry', 'Kalyan Nagar', 14, 1);
  assert.equal((await order(b)).status, 'unassigned');
  await call(admin, '/admin/settings', { ...rules, direct_when_offline: true }, 'PUT');
  assert.equal((await order(b)).status, 'assigned');                                                            // by itself
  const home = users.find((u) => u.name === 'HomeCraft Works').id;
  await call(admin, `/admin/vendors/${home}/online`, { online: true });
  const { body: { id: c } } = await book('Carpentry', 'Kalyan Nagar', 14, 2);
  assert.equal((await order(c)).vendor, 'HomeCraft Works');                                                     // one online again
  await query("UPDATE users SET vendor_online=true WHERE role='vendor'");
});
