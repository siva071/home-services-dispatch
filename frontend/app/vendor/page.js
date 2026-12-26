'use client';
import Link from 'next/link';
import { rupees } from '../../lib/api';
import { useVendor } from '../../lib/VendorApp';
import { VendorOrder } from '../../lib/VendorOrder';

export default function Home() {
  const { data } = useVendor();
  const today = data.earnings.days.at(-1), t = data.totals;
  const active = data.orders.filter((o) => ['offered', 'assigned', 'started'].includes(o.status));
  const free = data.workers.filter((w) => w.online && !w.load);
  return (
    <><div className="nums">{[['Active jobs', t.active], ['Completed today', today.jobs], ['Earned today', rupees(today.value)], ['Customer rating', t.reviews ? t.stars : 'None yet']].map(([k, n]) => <div key={k}><b>{n}</b>{k}</div>)}</div>
      <div className="two">
        <section><h2 style={{ marginBottom: 14 }}>Active jobs</h2>{active.map((o) => <VendorOrder key={o.id} o={o} />)}
          {!active.length && <div className="live"><h2>{data.workers.length ? 'Waiting for new orders' : 'Add your first worker'}</h2><p className="mute">{data.workers.length ? 'New jobs appear here by themselves.' : <Link href="/vendor/workers">Go to Workers</Link>}</p></div>}</section>
        <section><h2 style={{ marginBottom: 14 }}>Free now ({free.length} of {data.workers.length})</h2>
          {free.map((w) => <div className="item" key={w.id}><b>{w.name}</b><br /><small>{w.skills.join(', ')}, {w.area}</small></div>)}
          {!free.length && <p className="mute">Nobody is free at the moment.</p>}</section>
      </div></>
  );
}
