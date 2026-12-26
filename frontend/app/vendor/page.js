'use client';
import Link from 'next/link';
import { rupees } from '../../lib/api';
import { useVendor } from '../../lib/VendorApp';
import { VendorOrder } from '../../lib/VendorOrder';

export default function Home() {
  const { data, busy, act } = useVendor();
  const today = data.earnings.days.at(-1), t = data.totals;
  const active = data.orders.filter((o) => ['offered', 'assigned', 'started'].includes(o.status));
  const free = data.workers.filter((w) => w.online && !w.load);
  return (
    <>{!data.online && <div className="live row between" style={{ textAlign: 'left', marginBottom: 28 }}><div style={{ flex: '1 1 240px' }}><h2>You are offline</h2><p className="mute">Your company gets no new orders. Jobs you already have stay with your workers.</p></div><button className="go" disabled={busy} onClick={() => act('/vendor/online', { online: true })}>Go online</button></div>}<div className="nums">{[['Active jobs', t.active], ['Completed today', today.jobs], ['Earned today', rupees(today.value)], ['Customer rating', t.reviews ? t.stars : 'None yet']].map(([k, n]) => <div key={k}><b>{n}</b>{k}</div>)}</div>
      <div className="two">
        <section><h2 style={{ marginBottom: 14 }}>Active jobs</h2>{active.map((o) => <VendorOrder key={o.id} o={o} />)}
          {!active.length && <div className="live"><h2>{!data.workers.length ? 'Add your first worker' : data.online ? 'Waiting for new orders' : 'No active jobs'}</h2><p className="mute">{data.workers.length ? (data.online ? 'New jobs appear here by themselves.' : 'Go online to get new jobs.') : <Link href="/vendor/workers">Go to Workers</Link>}</p></div>}</section>
        <section><h2 style={{ marginBottom: 14 }}>Free now ({free.length} of {data.workers.length})</h2>
          {free.map((w) => <div className="item" key={w.id}><b>{w.name}</b><br /><small>{w.skills.join(', ')}, {w.area}</small></div>)}
          {!free.length && <p className="mute">Nobody is free at the moment.</p>}</section>
      </div></>
  );
}
