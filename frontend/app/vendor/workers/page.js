'use client';
import { useState } from 'react';
import { AddWorker } from '../../../lib/AddWorker';
import { useVendor } from '../../../lib/VendorApp';

function Row({ w }) {
  const { busy, act } = useVendor();
  const [mode, setMode] = useState('');
  const path = `/vendor/workers/${w.id}`;
  return (
    <div className="item"><div className="row between"><div style={{ flex: '1 1 180px' }}><b>{w.name}</b><br /><small>{w.skills.join(', ')}<br />{w.area}, rated {w.rating}, {w.load} in hand</small></div>
      <button className={w.online ? 'go' : ''} disabled={busy} aria-label={`${w.name} is ${w.online ? 'online' : 'offline'}, switch`} onClick={() => act(`${path}/online`, { online: !w.online })}>{w.online ? 'Online' : 'Offline'}</button></div>
      {mode === '' && <div className="row" style={{ marginTop: 8 }}><button onClick={() => setMode('edit')}>Edit</button><button className="danger" onClick={() => setMode('remove')}>Remove</button></div>}
      {mode === 'edit' && <AddWorker to={path} worker={w} onClose={() => setMode('')} busy={busy} act={act} />}
      {mode === 'remove' && <div className="stack"><p>Remove {w.name}? They will get no more orders. Old orders stay in your list.</p><div className="row"><button className="danger" disabled={busy} onClick={() => act(path, {}, 'DELETE').then(() => setMode(''))}>Yes, remove</button><button onClick={() => setMode('')}>Keep</button></div></div>}
    </div>
  );
}
export default function Workers() {
  const { data, busy, act } = useVendor();
  return (
    <div className="two"><section><h2 style={{ marginBottom: 14 }}>Our workers ({data.workers.length})</h2>
      {data.workers.map((w) => <Row key={w.id} w={w} />)}{!data.workers.length && <p className="mute">Add your first worker to start getting orders.</p>}</section>
      <div style={{ marginTop: -32 }}><AddWorker to="/vendor/workers" busy={busy} act={act} /></div></div>
  );
}
