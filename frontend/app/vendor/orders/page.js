'use client';
import { useState } from 'react';
import { useVendor } from '../../../lib/VendorApp';
import { VendorOrder } from '../../../lib/VendorOrder';

const SHOW = { All: () => true, Active: (o) => ['offered', 'assigned', 'started'].includes(o.status), Completed: (o) => o.status === 'done' };

export default function Orders() {
  const { data } = useVendor();
  const [show, setShow] = useState('All');
  const [find, setFind] = useState('');
  const q = find.trim().toLowerCase();
  const list = data.orders.filter(SHOW[show]).filter((o) => `${o.id} ${o.service} ${o.customer} ${o.area} ${o.worker}`.toLowerCase().includes(q));
  return (
    <section style={{ maxWidth: 720 }}><h2 style={{ marginBottom: 14 }}>Orders</h2>
      <div className="chips">{Object.keys(SHOW).map((k) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{k} ({data.orders.filter(SHOW[k]).length})</button>)}</div>
      <label className="f" htmlFor="find">Search</label><input type="text" id="find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Service, customer, area or worker" style={{ marginBottom: 18 }} />
      {list.map((o) => <VendorOrder key={o.id} o={o} />)}
      {!list.length && <p className="mute">{data.orders.length ? 'No orders match.' : 'Orders appear here when one of your workers gets a job.'}</p>}</section>
  );
}
