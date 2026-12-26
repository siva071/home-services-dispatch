'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Kept per tab, so you can be a customer in one tab and a worker in another.
export const session = {
  get: () => { try { return JSON.parse(sessionStorage.getItem('session')); } catch { return null; } },
  set: (s) => sessionStorage.setItem('session', JSON.stringify(s)),
  clear: () => sessionStorage.removeItem('session'),
};

export async function api(path, { method, data } = {}) {
  const res = await fetch('/api' + path, {
    method: method || (data ? 'POST' : 'GET'), cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.get()?.token || ''}` },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) { session.clear(); window.location.href = '/'; }
  if (!res.ok) throw new Error(body.error || 'Cannot reach the server');
  return body;
}

// Loads a path and keeps it fresh. act() sends a change, then reloads.
export function useLive(path, every = 2000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const n = ++latest.current;
    const d = await api(path);
    if (n === latest.current) setData(d);
  }, [path]);
  useEffect(() => {
    let offline = false;
    const go = () => load().then(
      () => { if (offline) { offline = false; setError(''); } },
      (e) => { offline = true; setError(e.message); });
    go();
    const t = setInterval(go, every);
    return () => clearInterval(t);
  }, [load, every]);
  const act = async (to, d = {}, method = 'POST') => {
    setBusy(true); setError('');
    try { const r = await api(to, { method, data: d }); await load(); return r; }
    catch (e) { setError(e.message); load().catch(() => {}); return null; }
    finally { setBusy(false); }
  };
  return { data, error, busy, act };
}

export const SLOTS = ['9–11 am', '11 am–1 pm', '2–4 pm', '4–6 pm'];
export const LABEL = { offered: 'Finding worker', assigned: 'Assigned', started: 'In progress', done: 'Completed', unassigned: 'Needs admin', cancelled: 'Cancelled' };
export const rupees = (n) => '₹' + n.toLocaleString('en-IN');
export const niceDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const when = (o) => `${niceDay(o.day)}, ${SLOTS[o.slot]}`;
// "YYYY-MM-DD" in India, n days from today
export const indiaDay = (n) => new Date(Date.now() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
