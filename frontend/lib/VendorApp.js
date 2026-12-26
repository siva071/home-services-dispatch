'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { api, session, useLive } from './api';
import { Alert } from './Shell';

const Data = createContext(null);
export const useVendor = () => useContext(Data);   // { data, busy, act } shared by all vendor screens

const TABS = [['/vendor', 'Home'], ['/vendor/orders', 'Orders'], ['/vendor/workers', 'Workers'], ['/vendor/earnings', 'Earnings']];

function SignIn({ onDone }) {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/demo-users').then((u) => setList(u.filter((x) => x.role === 'vendor')), (e) => setError(e.message)); }, []);
  const go = async (path, data) => {
    setBusy(true); setError('');
    try { session.set(await api(path, { data })); onDone(); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <><div className="hero"><div className="wrap"><h1>Vendor app</h1><p>Get orders for your workers, see who is on which job, and follow your earnings.</p></div></div>
      <main className="wrap"><Alert text={error} /><div className="two">
        <section><h2>Log in</h2><p className="mute" style={{ marginTop: 6 }}>Demo login, no password needed.</p>
          <div className="stack">{list.map((v) => <button key={v.id} className="pick" disabled={busy} onClick={() => go('/demo-login', { userId: v.id })}>{v.name}<small>{v.team} {v.team === 1 ? 'worker' : 'workers'}</small></button>)}</div></section>
        <form onSubmit={(e) => { e.preventDefault(); go('/demo-vendor', { name: new FormData(e.currentTarget).get('company') }); }}>
          <h2>Register your company</h2><p className="mute" style={{ margin: '6px 0 14px' }}>Then add your workers and they can get orders straight away.</p>
          <label className="f" htmlFor="company">Company name</label><input type="text" id="company" name="company" required minLength={2} maxLength={40} />
          <button className="go" style={{ marginTop: 14 }} disabled={busy}>Register</button></form>
      </div></main></>
  );
}
function Inside({ onLeave, children }) {
  const { data, error, busy, act } = useLive('/vendor');
  const path = usePathname();
  return (
    <div className="vapp">
      <header className="vtop"><div className="wrap row between"><div><b>{data?.name || 'Vendor app'}</b><br /><small><Link href="/vendor/profile">Edit company name</Link></small></div><span className="row">{data && <button className={data.online ? 'go' : ''} disabled={busy} aria-label={`Your company is ${data.online ? 'online' : 'offline'}, switch`} onClick={() => act('/vendor/online', { online: !data.online })}>{data.online ? 'Online' : 'Offline'}</button>}<button onClick={onLeave}>Log out</button></span></div></header>
      <nav className="vnav" aria-label="Vendor app"><div className="wrap">{TABS.map(([to, t]) => <Link key={to} href={to} aria-current={path === to ? 'page' : undefined}>{t}</Link>)}</div></nav>
      <main className="wrap"><Alert text={error} />{data && <Data.Provider value={{ data, busy, act }}>{children}</Data.Provider>}</main>
    </div>
  );
}
export function VendorApp({ children }) {
  const [state, setState] = useState('loading');
  const check = () => setState(session.get()?.user?.role === 'vendor' ? 'in' : 'out');
  useEffect(check, []);
  if (state === 'loading') return null;
  if (state === 'out') return <SignIn onDone={check} />;
  return <Inside onLeave={() => { session.clear(); check(); }}>{children}</Inside>;
}
