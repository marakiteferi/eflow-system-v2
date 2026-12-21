import { useState, useEffect } from 'react';
import api from '../../api';
import { Card, CardHeader, StatStrip } from '../ui';

const OUTCOMES = [
  { key: 'approved', name: 'Approved', color: 'bg-green-500' },
  { key: 'pending', name: 'In review', color: 'bg-amber-500' },
  { key: 'rejected', name: 'Rejected', color: 'bg-red-500' },
];

/** All documents as one bar, split by where they ended up */
const OutcomeBar = ({ documents }) => {
  const parts = OUTCOMES.map((o) => ({ ...o, value: Number(documents[o.key]) || 0 }));
  const total = parts.reduce((sum, o) => sum + o.value, 0);
  if (total === 0) return <p className="text-sm text-gray-500 py-10 text-center">No documents yet.</p>;
  const share = (n) => Math.round((n / total) * 100);
  return (
    <>
      <div className="flex gap-0.5 h-3 rounded overflow-hidden" aria-hidden="true">
        {parts.filter((o) => o.value > 0).map((o) => (
          <div key={o.key} title={`${o.name}: ${o.value} (${share(o.value)}%)`} className={o.color} style={{ flex: o.value }} />
        ))}
      </div>
      <table className="w-full text-sm mt-5 tabular-nums">
        <thead className="sr-only"><tr><th>Outcome</th><th>Documents</th><th>Share</th></tr></thead>
        <tbody>
          {parts.map((o) => (
            <tr key={o.key}>
              <td className="py-1.5 text-gray-700"><span className={`inline-block w-2 h-2 rounded-full mr-2.5 ${o.color}`} />{o.name}</td>
              <td className="py-1.5 text-right font-medium text-gray-900">{o.value}</td>
              <td className="py-1.5 w-16 text-right text-gray-500">{share(o.value)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

/** How much is waiting in each office, longest queue first */
const OfficeQueues = ({ offices }) => {
  if (offices.length === 0) return <p className="text-sm text-gray-500 py-10 text-center">No offices yet.</p>;
  const rows = offices.map((o) => ({ name: o.name, waiting: Number(o.waiting) || 0, unclaimed: Number(o.unclaimed) || 0, overdue: Number(o.overdue) || 0 }))
    .sort((a, b) => b.waiting - a.waiting);
  const max = Math.max(1, ...rows.map((o) => o.waiting));
  return (
    <ul className="space-y-4">
      {rows.map((o) => {
        const notes = [o.unclaimed > 0 && `${o.unclaimed} unclaimed`].filter(Boolean);
        return (
          <li key={o.name} title={`${o.name}: ${o.waiting} waiting, ${o.unclaimed} unclaimed, ${o.overdue} overdue`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-gray-700 truncate">{o.name}</span>
              <span className="text-gray-500 whitespace-nowrap tabular-nums">
                {notes.length > 0 && <>{notes.join(', ')} · </>}
                {o.overdue > 0 && <span className="text-red-700">{o.overdue} overdue · </span>}
                <span className="font-medium text-gray-900">{o.waiting}</span> waiting
              </span>
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden" aria-hidden="true">
              <div className="h-full bg-brand-500 rounded-full" style={{ width: `${(o.waiting / max) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
};

/** System-wide numbers for people with an admin permission, shown on the Dashboard. */
const AdminOverview = () => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/admin/stats').then((r) => setStats(r.data)).catch(() => setStats(false));
  }, []);

  if (!stats) return null;
  const d = stats.documents;

  return (
    <section aria-label="System overview">
      <h2 className="text-lg font-semibold tracking-[-0.01em] text-gray-900 mb-4">System overview</h2>
      <div className="space-y-4">
        <StatStrip label="System totals" items={[
          { label: 'Documents', value: d.total },
          { label: 'Overdue', value: stats.overdue, alert: Number(stats.overdue) > 0 },
          { label: 'Workflows', value: stats.workflows },
          { label: 'Active accounts', value: stats.users },
        ]} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card><CardHeader title="Documents by outcome" /><div className="p-5"><OutcomeBar documents={d} /></div></Card>
          <Card><CardHeader title="Office queues" /><div className="p-5"><OfficeQueues offices={stats.offices} /></div></Card>
        </div>
      </div>
    </section>
  );
};

export default AdminOverview;
