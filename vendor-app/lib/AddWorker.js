'use client';
import { useEffect, useState } from 'react';
import { api } from './api';

// Used by vendors for their own team, and by the admin, who also picks the vendor.
// Give it a worker to edit that worker instead.
export function AddWorker({ to, vendors, worker, onClose, busy, act }) {
  const [cat, setCat] = useState(null);
  const [added, setAdded] = useState('');
  useEffect(() => { api('/catalog').then(setCat, () => {}); }, []);
  const add = async (e) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    setAdded('');
    if (await act(to, { ...(vendors && { vendorId: +f.get('vendor') }), name: f.get('name'), areaId: +f.get('area'), serviceIds: f.getAll('skill').map(Number) }, worker ? 'PUT' : 'POST')) { setAdded(f.get('name')); worker ? onClose() : form.reset(); }
  };
  if (!cat) return null;
  return (
    <form onSubmit={add} style={{ marginTop: 32 }}><h2>{worker ? `Edit ${worker.name}` : 'Add a worker'}</h2>
      {vendors && <div style={{ marginTop: 14 }}><label className="f" htmlFor="vendor">Vendor</label><select id="vendor" name="vendor">{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>}
      <div className="pair" style={{ marginTop: 14 }}>
        <div><label className="f" htmlFor="name">Name</label><input type="text" id="name" name="name" defaultValue={worker?.name} required minLength={2} maxLength={40} /></div>
        <div><label className="f" htmlFor="area">Area</label><select id="area" name="area" defaultValue={worker?.area_id}>{cat.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div></div>
      <fieldset><legend>Services</legend><div className="tiles">{cat.services.map((s) => <label key={s.id}><input type="checkbox" name="skill" value={s.id} defaultChecked={worker?.service_ids.includes(s.id)} /><b>{s.name}</b></label>)}</div></fieldset>
      <div className="row"><button className="go" disabled={busy}>{worker ? 'Save changes' : 'Add worker'}</button>{onClose && <button type="button" onClick={onClose}>Close</button>}{added && <span role="status">{added} can get orders now</span>}</div>
    </form>
  );
}
