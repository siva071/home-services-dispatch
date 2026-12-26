'use client';
import { rupees, useLive, when } from '../../lib/api';
import { Alert, Shell, Tag } from '../../lib/Shell';

function Worker() {
  const { data, error, busy, act } = useLive('/worker', 1000);
  if (!data) return <Alert text={error} />;
  const fresh = data.jobs.filter((o) => o.status === 'offered');
  const active = data.jobs.filter((o) => ['assigned', 'started'].includes(o.status));
  const done = data.jobs.filter((o) => o.status === 'done').reverse();
  const card = (o) => (
    <div className="item" key={o.id}><div className="row between"><h3>{o.id}, {o.service}</h3><Tag status={o.status} /></div>
      <p>{when(o)}<br />{o.customer}, {o.customer_phone}<br />{o.address}, {o.area}{data.demo && o.free_in != null && <><br />Finishes by itself in {o.free_in} min</>}</p>
      <div style={{ marginTop: 10 }}>
        {o.status === 'assigned' && <button className="go" disabled={busy} onClick={() => act(`/jobs/${o.id}/start`)}>Start job</button>}
        {o.status === 'started' && <button className="go" disabled={busy} onClick={() => act(`/jobs/${o.id}/done`)}>Mark completed</button>}</div></div>);
  return (
    <><Alert text={error} />
      <div className="row between" style={{ marginBottom: 20 }}><div><h2>{data.name}</h2><small>{data.vendor && `${data.vendor}, `}{data.area}, rated {data.rating}</small></div>
        <button className={data.online ? 'go' : ''} disabled={busy} onClick={() => act('/worker/online', { online: !data.online })}>{data.online ? 'Online: go offline' : 'Offline: go online'}</button></div>
      <div className="two">
        <div aria-live="polite">{fresh.map((o) => (
          <div className="offer" key={o.id}><div className="row between"><h2>New request</h2><span className="clock">{o.seconds_left}s</span></div>
            <p style={{ margin: '10px 0 16px' }}><b>{o.service}</b>, {rupees(o.price)}<br />{o.area}, {o.distance} km away<br />{when(o)}</p>
            <div className="row"><button disabled={busy} onClick={() => act(`/jobs/${o.id}/reject`)}>Reject</button><button className="go" disabled={busy} onClick={() => act(`/jobs/${o.id}/accept`)}>Accept</button></div></div>))}
          {!fresh.length && <div className="live"><h2>{data.online ? 'Waiting for new orders' : 'You are offline'}</h2><p className="mute">{data.online ? 'New requests appear here by themselves.' : 'Go online to get new requests.'}</p></div>}</div>
        <div><h2 style={{ marginBottom: 14 }}>My jobs</h2>{active.map(card)}{!active.length && <p className="mute">No active jobs.</p>}
          {done.length > 0 && <details><summary>Completed ({done.length})</summary>{done.map(card)}</details>}</div>
      </div></>
  );
}
export default function Page() { return <Shell role="worker"><Worker /></Shell>; }
