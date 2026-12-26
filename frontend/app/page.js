'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, session } from '../lib/api';
import { Alert } from '../lib/Shell';

export default function Login() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { api('/demo-users').then(setUsers, (e) => setError(e.message)); }, []);
  const enter = async (u) => {
    setError('');
    try { session.set(await api('/demo-login', { data: { userId: u.id } })); router.push('/' + u.role); }
    catch (e) { setError(e.message); }
  };
  const list = (role) => users.filter((u) => u.role === role).map((u) => (
    <button key={u.id} className="pick" onClick={() => enter(u)}>{u.name}{u.skills && <small>{u.skills}, {u.area}{u.vendor && <><br />{u.vendor}</>}</small>}{u.role === 'vendor' && <small>{u.team} {u.team === 1 ? 'worker' : 'workers'}</small>}</button>));
  return (
    <>
      <div className="hero"><div className="wrap"><h1>Home services dispatch</h1>
        <p>Demo login: choose who you want to be, no password needed. Open a second tab to see the customer and the worker side by side.</p></div></div>
      <main className="wrap"><Alert text={error} />
        <div className="two">
          <div><h2>Customer</h2><div className="stack">{list('customer')}</div>
            <h2 style={{ marginTop: 32 }}>Vendor</h2><div className="stack">{list('vendor')}<a href="/vendor">Open the vendor app or register a company</a></div>
            <h2 style={{ marginTop: 32 }}>Admin</h2><div className="stack">{list('admin')}</div></div>
          <div><h2>Worker</h2><div className="stack">{list('worker')}</div></div>
        </div>
      </main>
    </>
  );
}
