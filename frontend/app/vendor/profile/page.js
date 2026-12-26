'use client';
import { useState } from 'react';
import { useVendor } from '../../../lib/VendorApp';

export default function Profile() {
  const { data, busy, act } = useVendor();
  const [saved, setSaved] = useState(false);
  const save = async (e) => { e.preventDefault(); setSaved(false); setSaved(!!(await act('/vendor/profile', { name: new FormData(e.currentTarget).get('company') }, 'PUT'))); };
  return (
    <div style={{ maxWidth: 480 }}><form onSubmit={save}><h2 style={{ marginBottom: 14 }}>Company</h2>
      <label className="f" htmlFor="company">Company name</label><input type="text" id="company" name="company" defaultValue={data.name} required minLength={2} maxLength={40} />
      <div className="row" style={{ marginTop: 14 }}><button className="go" disabled={busy}>Save</button>{saved && <span role="status">Saved</span>}</div></form>
</div>
  );
}
