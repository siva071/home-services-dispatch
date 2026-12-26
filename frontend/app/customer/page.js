'use client';
import { useEffect, useState } from 'react';
import { api, indiaDay, niceDay, rupees, SLOTS, useLive, when } from '../../lib/api';
import { Alert, Shell, Tag } from '../../lib/Shell';

const initials = (n) => n.split(' ').map((x) => x[0]).join('').slice(0, 2);
const STEP = { offered: 1, assigned: 2, started: 3, done: 4 };

function Live({ o, busy, act }) {
  return (
    <section aria-live="polite">
      <div className={`live ${o.status}`}>
        {o.status === 'offered' && <><div className="radar"><i /><i /><i /><span className="face">{initials(o.worker)}</span></div>
          <h2>Finding your worker</h2><p className="mute">Asking {o.worker}, {o.distance} km away{o.asked > 1 ? ` (${o.asked} asked so far)` : ''}. {o.seconds_left}s to reply.</p></>}
        {['assigned', 'started', 'done'].includes(o.status) && <><div className="face">{initials(o.worker)}</div>
          <h2>{{ assigned: `${o.worker} is assigned`, started: `${o.worker} is working`, done: 'Job completed' }[o.status]}</h2>
          <p className="mute">{o.vendor && `From ${o.vendor}. `}Rated {o.worker_rating}{o.distance != null && `, ${o.distance} km away`}{o.worker_phone && `, phone ${o.worker_phone}`}</p></>}
        {o.status === 'unassigned' && <><h2>We’re arranging someone for you</h2><p className="mute">Everyone nearby is busy. Our team will assign a worker.</p></>}
        {o.status === 'cancelled' && <h2>Order cancelled</h2>}
      </div>
      <ol className="steps">{['Worker found', 'Assigned', 'Started', 'Completed'].map((t, i) => <li key={t} className={i < (STEP[o.status] || 0) ? 'on' : ''}>{t}</li>)}</ol>
      <p><b>Order {o.id}: {o.service}</b>, {rupees(o.price)}<br />{when(o)}<br />{o.address}, {o.area}</p>
      <div className="row" style={{ marginTop: 14 }}>
        {['offered', 'assigned', 'unassigned'].includes(o.status) && <button disabled={busy} onClick={() => act(`/orders/${o.id}/cancel`)}>Cancel order</button>}
        {o.status === 'done' && (o.stars ? <span>You rated this {o.stars} out of 5</span> : <><span>Rate the work:</span>
          {[1, 2, 3, 4, 5].map((n) => <button key={n} disabled={busy} aria-label={`${n} out of 5`} onClick={() => act(`/orders/${o.id}/rate`, { stars: n })}>{n}</button>)}</>)}
      </div>
    </section>
  );
}

function Customer() {
  const { data: orders, error, busy, act } = useLive('/orders');
  const [cat, setCat] = useState(null);
  const [catError, setCatError] = useState('');
  const [open, setOpen] = useState(null);
  useEffect(() => { api('/catalog').then(setCat, (e) => setCatError(e.message)); }, []);
  const current = orders?.find((o) => o.id === open) || orders?.[0];
  const book = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const made = await act('/orders', { serviceId: +f.get('service'), areaId: +f.get('area'), address: f.get('address'), day: f.get('day'), slot: +f.get('slot') });
    if (made) { setOpen(made.id); document.getElementById('live')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  };
  return (
    <><Alert text={error || catError} />
      <div className="two">
        <form onSubmit={book}><h2>Book a service</h2>
          {cat && <><fieldset><legend>Service</legend><div className="tiles">{cat.services.map((s, i) => (
            <label key={s.id}><input type="radio" name="service" value={s.id} defaultChecked={!i} /><b>{s.name}</b><small>{rupees(s.price)}</small></label>))}</div></fieldset>
            <div style={{ marginBottom: 14 }}><label className="f" htmlFor="address">Address</label><input type="text" id="address" name="address" required minLength={5} maxLength={200} placeholder="House number and street" /></div>
            <div style={{ marginBottom: 14 }}><label className="f" htmlFor="area">Area</label><select id="area" name="area">{cat.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="pair">
              <div><label className="f" htmlFor="day">Day</label><select id="day" name="day" defaultValue={indiaDay(1)}>{[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={indiaDay(n)}>{niceDay(indiaDay(n))}</option>)}</select></div>
              <div><label className="f" htmlFor="slot">Time</label><select id="slot" name="slot">{SLOTS.map((t, i) => <option key={t} value={i}>{t}</option>)}</select></div>
            </div>
            <button className="go" disabled={busy}>{busy ? 'Please wait' : 'Place order'}</button></>}
        </form>
        <div id="live">{current ? <Live o={current} busy={busy} act={act} /> : orders && <div className="live"><h2>No orders yet</h2><p className="mute">Place an order and we’ll find a worker straight away.</p></div>}
          {orders?.length > 1 && <><h3 style={{ marginTop: 28 }}>My orders</h3><div className="stack">{orders.map((o) => (
            <button key={o.id} className="pick" aria-current={o.id === current.id} onClick={() => setOpen(o.id)}><span className="row between">{o.id}, {o.service}<Tag status={o.status} /></span><small>{when(o)}</small></button>))}</div></>}
        </div>
      </div></>
  );
}
export default function Page() { return <Shell role="customer"><Customer /></Shell>; }
