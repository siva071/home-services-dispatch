'use client';
import Link from 'next/link';
import { useState } from 'react';
import { rupees } from '../../lib/api';
import { useVendor } from '../../lib/VendorApp';
import { VendorOrder } from '../../lib/VendorOrder';

function DemoOrders() {
  const { data: { auto: a, workers }, busy, act } = useVendor();
  const [gap, setGap] = useState(300);
  const ready = workers.some((w) => w.online);
  return (
    <div className={`live row between ${a.running ? 'offered' : ''}`} style={{ textAlign: 'left', marginBottom: 28 }}>
      <div style={{ flex: '1 1 240px' }}><h2>{a.running ? 'Customer orders are coming in' : 'Customer orders are stopped'}</h2>
        <p className="mute">{ready ? 'While this app is open, demo orders are assigned to your workers automatically.' : 'Add a worker, or switch one to Online, to get orders.'}</p></div>
      {a.running ? <><div><small style={{ color: 'inherit' }}>Next order in</small><div className="clock">{Math.floor(a.wait / 60)}:{String(a.wait % 60).padStart(2, '0')}</div></div>
        <button disabled={busy} onClick={() => act('/vendor/auto-orders', { on: false })}>Stop</button></>
        : <><select aria-label="How often orders arrive" value={gap} onChange={(e) => setGap(+e.target.value)} style={{ width: 'auto' }}><option value={300}>Within every 5 minutes</option><option value={6}>Every few seconds</option></select>
          <button className="go" disabled={busy} onClick={() => act('/vendor/auto-orders', { on: true, gap })}>Start orders</button></>}
    </div>
  );
}
export default function Home() {
  const { data } = useVendor();
  const today = data.earnings.days.at(-1), t = data.totals;
  const active = data.orders.filter((o) => ['offered', 'assigned', 'started'].includes(o.status));
  const free = data.workers.filter((w) => w.online && !w.load);
  return (
    <>{data.demo && <DemoOrders />}<div className="nums">{[['Active jobs', t.active], ['Completed today', today.jobs], ['Earned today', rupees(today.value)], ['Customer rating', t.reviews ? t.stars : 'None yet']].map(([k, n]) => <div key={k}><b>{n}</b>{k}</div>)}</div>
      <div className="two">
        <section><h2 style={{ marginBottom: 14 }}>Active jobs</h2>{active.map((o) => <VendorOrder key={o.id} o={o} />)}
          {!active.length && <div className="live"><h2>{data.workers.length ? 'Waiting for new orders' : 'Add your first worker'}</h2><p className="mute">{data.workers.length ? 'New jobs appear here by themselves.' : <Link href="/vendor/workers">Go to Workers</Link>}</p></div>}</section>
        <section><h2 style={{ marginBottom: 14 }}>Free now ({free.length} of {data.workers.length})</h2>
          {free.map((w) => <div className="item" key={w.id}><b>{w.name}</b><br /><small>{w.skills.join(', ')}, {w.area}</small></div>)}
          {!free.length && <p className="mute">Nobody is free at the moment.</p>}</section>
      </div></>
  );
}
