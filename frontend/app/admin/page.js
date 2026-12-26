'use client';
import { useState } from 'react';
import { rupees, useLive, when } from '../../lib/api';
import { AddWorker } from '../../lib/AddWorker';
import { Alert, Shell, Tag } from '../../lib/Shell';

const RULES = [['w_distance', 'Close to the customer'], ['w_load', 'Fewer jobs in hand'], ['w_rating', 'Higher rating']];

function Rules({ start, busy, act }) {
  const [s, setS] = useState(start);
  const [saved, setSaved] = useState(false);
  const set = (k, v) => { setS({ ...s, [k]: v }); setSaved(false); };
  const save = async (e) => { e.preventDefault(); const { auto_left, auto_gap, auto_in, all_offline, ...rest } = s; setSaved(!!(await act('/admin/settings', rest, 'PUT'))); };
  return (
    <form onSubmit={save}><h2>Assignment rules</h2>
      <p className="mute" style={{ margin: '6px 0 14px' }}>A worker must have the skill, be online with an online vendor, and be free at that time. These settings then decide who is asked first.</p>
      {RULES.map(([k, t]) => <div key={k}><label className="f" htmlFor={k}>{t}</label><input type="range" id={k} min="0" max="10" value={s[k]} onChange={(e) => set(k, +e.target.value)} /></div>)}
      <label className="check"><input type="checkbox" checked={s.auto_accept} onChange={(e) => set('auto_accept', e.target.checked)} />Assign directly, without asking the worker</label>
      <label className="check"><input type="checkbox" checked={s.direct_when_offline} onChange={(e) => set('direct_when_offline', e.target.checked)} />If all vendors are offline, assign to workers directly</label>
      <label className="f" htmlFor="secs" style={{ marginTop: 10 }}>Time to respond</label>
      <select id="secs" value={s.offer_seconds} disabled={s.auto_accept} onChange={(e) => set('offer_seconds', +e.target.value)}>{[30, 60, 180].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select>
      <div className="row" style={{ marginTop: 14 }}><button className="go" disabled={busy}>Save rules</button>{saved && <span role="status">Saved</span>}</div>
    </form>
  );
}
function Manual({ o, workers, busy, act }) {
  const waiting = o.status === 'unassigned';
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const able = workers.filter((w) => w.skills.includes(o.service) && w.id !== o.worker_id);
  const to = able.some((w) => w.id === pick) ? pick : able[0]?.id;
  if (!waiting && !open) return <button style={{ marginTop: 8 }} onClick={() => setOpen(true)}>Change worker</button>;
  return (
    <div className="stack"><label className="f" htmlFor={`m-${o.id}`} style={{ margin: 0 }}>Assign a worker directly</label>
      <select id={`m-${o.id}`} value={to} onChange={(e) => setPick(+e.target.value)}>{able.map((w) => <option key={w.id} value={w.id}>{w.name}, {w.vendor || 'no vendor'}, {w.load} in hand{w.online ? '' : ' (offline)'}</option>)}</select>
      <div className="row"><button className="go" disabled={busy || !to} onClick={async () => { if (await act(`/admin/orders/${o.id}/assign`, { workerId: to })) setOpen(false); }}>Assign</button>
        {waiting ? <button disabled={busy} onClick={() => act(`/admin/orders/${o.id}/retry`)}>Search again</button> : <button onClick={() => setOpen(false)}>Keep {o.worker}</button>}</div></div>
  );
}
function Auto({ s, busy, act }) {
  const [gap, setGap] = useState(s.auto_gap);
  const on = s.auto_left > 0;
  const wait = `${Math.floor(s.auto_in / 60)}:${String(s.auto_in % 60).padStart(2, '0')}`;
  return (
    <div className={`live row between ${on ? 'offered' : ''}`} style={{ textAlign: 'left', marginBottom: 28 }}>
      <div style={{ flex: '1 1 260px' }}><h2>{on ? 'Customer orders are coming in' : 'Customer orders are stopped'}</h2>
        <p className="mute">{on ? (s.auto_gap > 60 ? 'A demo order arrives within every 5 minutes and goes to a worker who does that service.' : 'A demo order arrives every few seconds and goes to a worker who does that service.')
          : 'Start demo orders from your customers. Each one gets a worker by itself.'}</p></div>
      {on ? <><div><small style={{ color: 'inherit' }}>Next order in</small><div className="clock">{wait}</div></div>
        <button disabled={busy} onClick={() => act('/admin/auto-orders', { on: false })}>Stop</button></>
        : <><select aria-label="How often orders arrive" value={gap} onChange={(e) => setGap(+e.target.value)} style={{ width: 'auto' }}>
          <option value={300}>Within every 5 minutes</option><option value={6}>Every few seconds</option></select>
          <button className="go" disabled={busy} onClick={() => act('/admin/auto-orders', { on: true, gap })}>Start orders</button></>}
    </div>
  );
}
function VendorDetails({ v, workers, orders, busy, act }) {
  const [sure, setSure] = useState(false);
  const team = workers.filter((w) => w.vendor_id === v.id), jobs = orders.filter((o) => o.vendor_id === v.id).slice(0, 5);
  const services = [...new Set(team.flatMap((w) => w.skills))], areas = [...new Set(team.map((w) => w.area))];
  return (
    <details className="item vendor"><summary><span className="row between vsum"><span>{v.name}</span><small><span className={`tag ${v.online ? 'assigned' : ''}`}>{v.online ? 'Online' : 'Offline'}</span> {v.team} {v.team === 1 ? 'worker' : 'workers'}, {v.active} active, {v.done} completed, {rupees(v.value)}</small></span></summary>
      <div className="nums" style={{ margin: '14px 0 20px' }}>{[['Active jobs', v.active], ['Completed', v.done], ['Earned today', rupees(v.today)], ['Earned in total', rupees(v.value)], ['Customer rating', v.reviews ? `${v.stars} (${v.reviews})` : 'None yet']].map(([t, n]) => <div key={t}><b style={{ fontSize: 28 }}>{n}</b>{t}</div>)}</div>
      <p><b>Services:</b> {services.join(', ') || 'None yet'}<br /><b>Areas:</b> {areas.join(', ') || 'None yet'}</p>
      <div className="two" style={{ marginTop: 18 }}>
        <div><h3 style={{ marginBottom: 8 }}>Workers</h3>{team.map((w) => <div className="item row between" key={w.id}><span><b>{w.name}</b><br /><small>{w.skills.join(', ')}<br />{w.area}, rated {w.rating}, {w.load} in hand</small></span><span className="tag">{w.online ? 'Online' : 'Offline'}</span></div>)}{!team.length && <p className="mute">No workers yet, so this vendor gets no orders.</p>}</div>
        <div><h3 style={{ marginBottom: 8 }}>Latest orders</h3>{jobs.map((o) => <div className="item" key={o.id}><div className="row between"><b>{o.id}, {o.service}</b><Tag status={o.status} /></div><small>{o.customer}, {o.area}, {rupees(o.price)}<br />Worker: {o.worker}</small></div>)}{!jobs.length && <p className="mute">No recent orders.</p>}</div>
      </div>
      <div style={{ padding: '18px 0 14px' }}>{!sure ? <div className="row"><button className={v.online ? '' : 'go'} disabled={busy} onClick={() => act(`/admin/vendors/${v.id}/online`, { online: !v.online })}>{v.online ? 'Make offline' : 'Make online'}</button><button className="danger" onClick={() => setSure(true)}>Remove vendor</button></div>
        : <><p>Remove {v.name} and its workers? {v.active ? 'Jobs that have not started are assigned to other workers automatically.' : 'It has no active jobs.'} Old orders stay in your list. This cannot be undone.</p>
          <div className="row" style={{ marginTop: 10 }}><button className="danger" disabled={busy} onClick={() => act(`/admin/vendors/${v.id}`, {}, 'DELETE')}>Yes, remove {v.name}</button><button onClick={() => setSure(false)}>Keep</button></div></>}</div></details>
  );
}
function Vendors({ data, busy, act }) {
  const [name, setName] = useState('');
  const add = async (e) => { e.preventDefault(); if (await act('/admin/vendors', { name })) setName(''); };
  return (
    <section style={{ marginBottom: 36 }}><h2>Vendors ({data.vendors.filter((v) => v.online).length} of {data.vendors.length} online)</h2><p className="mute" style={{ margin: '6px 0 14px' }}>Only online vendors get orders automatically. Click a vendor to see its workers, orders and earnings.</p>
      {data.settings.all_offline && <div className="live offered" style={{ textAlign: 'left', marginBottom: 14 }} role="status"><h3>All vendors are offline</h3><p className="mute">{data.settings.direct_when_offline ? 'New orders go directly to free workers, without a vendor being online.' : 'New orders wait under Needs admin. Choose a worker for each one in the Orders list.'}</p></div>}
      {data.vendors.map((v) => <VendorDetails key={v.id} v={v} workers={data.workers} orders={data.orders} busy={busy} act={act} />)}
      <form onSubmit={add} className="item"><label className="f" htmlFor="vname">Add a vendor</label>
        <div className="row" style={{ flexWrap: 'nowrap', maxWidth: 480 }}><input type="text" id="vname" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} placeholder="Company name" />
          <button className="go" disabled={busy}>Add</button></div></form></section>
  );
}
function Admin() {
  const { data, error, busy, act } = useLive('/admin', 1000);
  if (!data) return <Alert text={error} />;
  const c = data.counts;
  return (
    <><Alert text={error} />
      <div className="nums">{[['Finding worker', c.offered], ['Assigned or in progress', (c.assigned || 0) + (c.started || 0)], ['Needs admin', c.unassigned], ['Completed', c.done]].map(([t, n]) => <div key={t}><b>{n || 0}</b>{t}</div>)}</div>
      <Auto s={data.settings} busy={busy} act={act} />
      <Vendors data={data} busy={busy} act={act} />
      <div className="two">
        <div><h2 style={{ marginBottom: 14 }}>Orders</h2>{!data.orders.length && <p className="mute">Orders will appear here.</p>}
          {data.orders.map((o) => (
            <div className="item" key={o.id}><div className="row between"><h3>{o.id}, {o.service}</h3><Tag status={o.status} /></div>
              <p>{o.customer}, {o.area}<br />{when(o)}{o.worker && <><br />{o.vendor && <>Vendor: <b>{o.vendor}</b><br /></>}Worker: <b>{o.worker}</b>{o.distance != null && `, ${o.distance} km away`}{data.demo && o.free_in != null && <><br />Free again in {o.free_in} min</>}</>}</p>
              {['unassigned', 'offered', 'assigned'].includes(o.status) && <Manual o={o} workers={data.workers} busy={busy} act={act} />}
              <details><summary>Order history</summary><ul className="log">{o.events.map((e, i) => <li key={i}>{new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}: {e.note}</li>)}</ul></details></div>))}</div>
        <div><Rules start={data.settings} busy={busy} act={act} />
          <h2 style={{ margin: '32px 0 14px' }}>Workers</h2>{data.workers.map((w) => (
            <div className="item row between" key={w.id}><div style={{ flex: '1 1 180px' }}><b>{w.name}</b><br /><small>{w.skills.join(', ')}<br />{w.vendor && `${w.vendor}, `}{w.area}, rated {w.rating}, {w.load} in hand</small></div><button className={w.online ? 'go' : ''} disabled={busy} aria-label={`${w.name} is ${w.online ? 'online' : 'offline'}, switch`} onClick={() => act(`/admin/workers/${w.id}/online`, { online: !w.online })}>{w.online ? 'Online' : 'Offline'}</button></div>))}
          <AddWorker to="/admin/workers" vendors={data.vendors} busy={busy} act={act} /></div>
      </div></>
  );
}
export default function Page() { return <Shell role="admin"><Admin /></Shell>; }
