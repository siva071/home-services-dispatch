'use client';
import { useState } from 'react';
import { useLive, when } from '../../lib/api';
import { AddWorker } from '../../lib/AddWorker';
import { Alert, Shell, Tag } from '../../lib/Shell';

const RULES = [['w_distance', 'Close to the customer'], ['w_load', 'Fewer jobs in hand'], ['w_rating', 'Higher rating']];

function Rules({ start, busy, act }) {
  const [s, setS] = useState(start);
  const [saved, setSaved] = useState(false);
  const set = (k, v) => { setS({ ...s, [k]: v }); setSaved(false); };
  const save = async (e) => { e.preventDefault(); const { auto_left, auto_gap, auto_in, ...rest } = s; setSaved(!!(await act('/admin/settings', rest, 'PUT'))); };
  return (
    <form onSubmit={save}><h2>Assignment rules</h2>
      <p className="mute" style={{ margin: '6px 0 14px' }}>A worker must have the skill, be online and be free at that time. These settings then decide who is asked first.</p>
      {RULES.map(([k, t]) => <div key={k}><label className="f" htmlFor={k}>{t}</label><input type="range" id={k} min="0" max="10" value={s[k]} onChange={(e) => set(k, +e.target.value)} /></div>)}
      <label className="check"><input type="checkbox" checked={s.auto_accept} onChange={(e) => set('auto_accept', e.target.checked)} />Assign directly, without asking the worker</label>
      <label className="f" htmlFor="secs" style={{ marginTop: 10 }}>Time to respond</label>
      <select id="secs" value={s.offer_seconds} disabled={s.auto_accept} onChange={(e) => set('offer_seconds', +e.target.value)}>{[30, 60, 180].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select>
      <div className="row" style={{ marginTop: 14 }}><button className="go" disabled={busy}>Save rules</button>{saved && <span role="status">Saved</span>}</div>
    </form>
  );
}
function Manual({ o, workers, busy, act }) {
  const able = workers.filter((w) => w.skills.includes(o.service));
  const [pick, setPick] = useState(able[0]?.id);
  return (
    <div className="stack"><select aria-label={`Worker for order ${o.id}`} value={pick} onChange={(e) => setPick(+e.target.value)}>{able.map((w) => <option key={w.id} value={w.id}>{w.name}{w.online ? '' : ' (offline)'}, {w.load} in hand</option>)}</select>
      <div className="row"><button className="go" disabled={busy || !pick} onClick={() => act(`/admin/orders/${o.id}/assign`, { workerId: pick })}>Assign</button>
        <button disabled={busy} onClick={() => act(`/admin/orders/${o.id}/retry`)}>Ask everyone again</button></div></div>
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
function Vendors({ list, busy, act }) {
  const [name, setName] = useState('');
  const add = async (e) => { e.preventDefault(); if (await act('/admin/vendors', { name })) setName(''); };
  return (
    <section><h2 style={{ margin: '32px 0 14px' }}>Vendors</h2>
      {list.map((v) => <div className="item row between" key={v.id}><b>{v.name}</b><small>{v.team} {v.team === 1 ? 'worker' : 'workers'}, {v.done} completed</small></div>)}
      <form onSubmit={add} className="item"><label className="f" htmlFor="vname">Add a vendor</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}><input type="text" id="vname" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} placeholder="Company name" />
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
      <div className="two">
        <div><h2 style={{ marginBottom: 14 }}>Orders</h2>{!data.orders.length && <p className="mute">Orders will appear here.</p>}
          {data.orders.map((o) => (
            <div className="item" key={o.id}><div className="row between"><h3>{o.id}, {o.service}</h3><Tag status={o.status} /></div>
              <p>{o.customer}, {o.area}<br />{when(o)}{o.worker && <><br />{o.vendor && <>Vendor: <b>{o.vendor}</b><br /></>}Worker: <b>{o.worker}</b>{o.distance != null && `, ${o.distance} km away`}{data.demo && o.free_in != null && <><br />Free again in {o.free_in} min</>}</>}</p>
              {o.status === 'unassigned' && <Manual o={o} workers={data.workers} busy={busy} act={act} />}
              <details><summary>Order history</summary><ul className="log">{o.events.map((e, i) => <li key={i}>{new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}: {e.note}</li>)}</ul></details></div>))}</div>
        <div><Rules start={data.settings} busy={busy} act={act} />
          <Vendors list={data.vendors} busy={busy} act={act} />
          <h2 style={{ margin: '32px 0 14px' }}>Workers</h2>{data.workers.map((w) => (
            <div className="item row between" key={w.id}><div style={{ flex: '1 1 180px' }}><b>{w.name}</b><br /><small>{w.skills.join(', ')}<br />{w.vendor && `${w.vendor}, `}{w.area}, rated {w.rating}, {w.load} in hand</small></div><button className={w.online ? 'go' : ''} disabled={busy} aria-label={`${w.name} is ${w.online ? 'online' : 'offline'}, switch`} onClick={() => act(`/admin/workers/${w.id}/online`, { online: !w.online })}>{w.online ? 'Online' : 'Offline'}</button></div>))}
          <AddWorker to="/admin/workers" vendors={data.vendors} busy={busy} act={act} /></div>
      </div></>
  );
}
export default function Page() { return <Shell role="admin"><Admin /></Shell>; }
