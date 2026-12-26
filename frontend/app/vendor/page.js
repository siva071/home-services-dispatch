'use client';
import { rupees, useLive, when } from '../../lib/api';
import { AddWorker } from '../../lib/AddWorker';
import { Alert, Shell, Tag } from '../../lib/Shell';

function Vendor() {
  const { data, error, busy, act } = useLive('/vendor');
  if (!data) return <Alert text={error} />;
  const t = data.totals;
  return (
    <><Alert text={error} />
      <div className="nums">{[['Workers', data.workers.length], ['Active jobs', t.active], ['Completed', t.done], ['Value of completed jobs', rupees(t.value)]].map(([k, n]) => <div key={k}><b>{n}</b>{k}</div>)}</div>
      <div className="two">
        <div><h2 style={{ marginBottom: 14 }}>Orders for our workers</h2>
          {!data.orders.length && <p className="mute">Orders appear here when one of your workers gets a job.</p>}
          {data.orders.map((o) => (
            <div className="item" key={o.id}><div className="row between"><h3>{o.id}, {o.service}</h3><Tag status={o.status} /></div>
              <p>{o.customer}, {o.area}<br />{when(o)}, {rupees(o.price)}<br />Worker: <b>{o.worker}</b>{data.demo && o.free_in != null && <><br />Free again in {o.free_in} min</>}</p></div>))}</div>
        <div><h2 style={{ marginBottom: 14 }}>Our workers</h2>
          {!data.workers.length && <p className="mute">Add your first worker below to start getting orders.</p>}
          {data.workers.map((w) => (
            <div className="item row between" key={w.id}><div style={{ flex: '1 1 180px' }}><b>{w.name}</b><br /><small>{w.skills.join(', ')}<br />{w.area}, rated {w.rating}, {w.load} in hand</small></div>
              <button className={w.online ? 'go' : ''} disabled={busy} aria-label={`${w.name} is ${w.online ? 'online' : 'offline'}, switch`} onClick={() => act(`/vendor/workers/${w.id}/online`, { online: !w.online })}>{w.online ? 'Online' : 'Offline'}</button></div>))}
          <AddWorker to="/vendor/workers" busy={busy} act={act} /></div>
      </div></>
  );
}
export default function Page() { return <Shell role="vendor"><Vendor /></Shell>; }
