'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LABEL, session } from './api';

export function Shell({ role, children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  useEffect(() => {
    const s = session.get();
    if (s?.user?.role === role) setUser(s.user); else router.replace('/');
  }, [role, router]);
  if (!user) return null;
  return (
    <>
      <header className="top"><div className="wrap row between">
        <b className="brand">Home services dispatch</b>
        <span className="row"><span>{user.name}</span>
          <button onClick={() => { session.clear(); router.push('/'); }}>Log out</button></span>
      </div></header>
      <main className="wrap">{children}</main>
    </>
  );
}
export const Tag = ({ status }) => <span className={`tag ${status}`}>{LABEL[status]}</span>;
export const Alert = ({ text }) => (text ? <p className="alert" role="alert">{text}</p> : null);
