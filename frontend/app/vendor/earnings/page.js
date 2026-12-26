'use client';
import { niceDay, rupees } from '../../../lib/api';
import { useVendor } from '../../../lib/VendorApp';

function Split({ title, rows }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return <section><h2 style={{ marginBottom: 8 }}>{title}</h2>{rows.map((r) => <div className="hbar" key={r.name}><b>{r.name}</b><span>{rupees(r.value)}, {r.jobs} {r.jobs === 1 ? 'job' : 'jobs'}</span><i style={{ width: `${(100 * r.value) / top}%` }} /></div>)}</section>;
}
export default function Earnings() {
  const { data: { earnings: e, totals: t } } = useVendor();
  const week = e.days.reduce((n, d) => n + d.value, 0), top = Math.max(1, ...e.days.map((d) => d.value));
  return (
    <><div className="nums">{[['Today', rupees(e.days.at(-1).value)], ['Last 7 days', rupees(week)], ['All time', rupees(t.value)], ['Average per job', t.done ? rupees(Math.round(t.value / t.done)) : '₹0']].map(([k, n]) => <div key={k}><b>{n}</b>{k}</div>)}</div>
      <h2>Last 7 days</h2><p className="mute">Full price of completed jobs. No platform fee is taken off.</p>
      <div className="bars">{e.days.map((d) => <div key={d.day}><span>{d.value ? rupees(d.value) : ''}</span><i style={{ height: `${(70 * d.value) / top}%` }} /><span>{niceDay(d.day).split(',')[0]}</span></div>)}</div>
      {t.done ? <div className="two"><Split title="By worker" rows={e.byWorker} /><Split title="By service" rows={e.byService} /></div> : <p className="mute">Completed jobs will show here.</p>}</>
  );
}
