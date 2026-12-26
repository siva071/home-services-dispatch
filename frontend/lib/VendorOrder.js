'use client';
import { useState } from 'react';
import { rupees, when } from './api';
import { Tag } from './Shell';
import { useVendor } from './VendorApp';

export function VendorOrder({ o }) {
  const { data, busy, act } = useVendor();
  const [open, setOpen] = useState(false);
  const others = data.workers.filter((w) => w.id !== o.worker_id && w.online && w.skills.includes(o.service));
  const [pick, setPick] = useState('');
  const to = others.some((w) => w.id === pick) ? pick : others[0]?.id;
  const canMove = ['offered', 'assigned'].includes(o.status);
  return (
    <div className="item"><div className="row between"><h3>{o.id}, {o.service}</h3><Tag status={o.status} /></div>
      <p>{o.customer}, {o.area}<br />{when(o)}, {rupees(o.price)}<br />Worker: <b>{o.worker}</b>{o.distance != null && `, ${o.distance} km away`}
        {data.demo && o.free_in != null && <><br />Free again in {o.free_in} min</>}{o.stars && <><br />Customer rated {o.stars} out of 5</>}</p>
      {canMove && !open && <button style={{ marginTop: 8 }} onClick={() => setOpen(true)}>Change worker</button>}
      {canMove && open && (others.length
        ? <div className="stack"><select aria-label={`New worker for order ${o.id}`} value={to} onChange={(e) => setPick(+e.target.value)}>{others.map((w) => <option key={w.id} value={w.id}>{w.name}, {w.area}, {w.load} in hand</option>)}</select>
          <div className="row"><button className="go" disabled={busy} onClick={async () => { if (await act(`/vendor/orders/${o.id}/worker`, { workerId: to })) setOpen(false); }}>Give the job</button><button onClick={() => setOpen(false)}>Keep {o.worker}</button></div></div>
        : <p className="mute" style={{ marginTop: 8 }}>No other online worker of yours does {o.service.toLowerCase()}.</p>)}
    </div>
  );
}
