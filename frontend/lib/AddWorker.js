'use client';
import { useEffect, useState } from 'react';
import { api } from './api';

// Used by vendors for their own team, and by the admin, who also picks the vendor.
export function AddWorker({ to, vendors, busy, act }) {
  const [cat, setCat] = useState(null);
  const [added, setAdded] = useState('');
  useEffect(() => { api('/catalog').then(setCat, () => {}); }, []);
  const add = async (e) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    setAdded('');
    if (await act(to, { ...(vendors && { vendorId: +f.get('vendor') }), name: f.get('name'), areaId: +f.get('area'), serviceIds: f.getAll('skill').map(Number) })) { setAdded(f.get('name')); form.reset(); }
  };
  if (!cat) return null;
  return (
    <form onSubmit={add} style={{ marginTop: 32 }}><h2>Add a worker</h2>
      {vendors && <div style={{ marginTop: 14 }}><label className="f" htmlFor="vendor">Vendor</label><select id="vendor" name="vendor">{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>}
      <div className="pair" style={{ marginTop: 14 }}>
        <div><label className="f" htmlFor="name">Name</label><input type="text" id="name" name="name" required minLength={2} maxLength={40} /></div>
        <div><label className="f" htmlFor="area">Area</label><select id="area" name="area">{cat.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div></div>
      <fieldset><legend>Services</legend><div className="tiles">{cat.services.map((s) => <label key={s.id}><input type="checkbox" name="skill" value={s.id} /><b>{s.name}</b></label>)}</div></fieldset>
      <div className="row"><button className="go" disabled={busy}>Add worker</button>{added && <span role="status">{added} can get orders now</span>}</div>
    </form>
  );
}
