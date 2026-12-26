import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../../api';
import { PageHeader, Card, CardHeader, Button, Avatar, Loading } from '../ui';
import { formatDate } from '../../format';

const TYPES = [
  { name: 'Student', text: 'Submits requests from Services and follows them to the end. Sees only their own documents.' },
  { name: 'Staff', text: 'Reviews the documents sent to them, to their office or to a position they hold. Can be given any of the permissions below.' },
  { name: 'Administrator', text: 'Has every permission. Only an Administrator can make or remove another Administrator.' },
];

/** Account types, the permissions staff can be given, and who holds each one. */
const PermissionsPanel = ({ showToast = () => {}, onOpenPeople }) => {
  const [data, setData] = useState(null);
  const toast = useRef(showToast);
  toast.current = showToast;

  const load = useCallback(async () => {
    try {
      setData((await api.get('/people/permissions')).data);
    } catch (err) {
      toast.current('error', err.response?.data?.message || 'Could not load permissions.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Permissions"
        subtitle="Every account has one account type. Staff can also be given individual permissions, so nobody needs full administrator access to do one job."
        actions={onOpenPeople && <Button onClick={onOpenPeople}>Change someone's access</Button>}
      />

      <Card className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line">
        {TYPES.map((t) => (
          <div key={t.name} className="p-5">
            <h2 className="text-[15px] font-semibold text-gray-900">{t.name}</h2>
            <p className="text-sm leading-6 text-gray-500 mt-1 text-pretty">{t.text}</p>
          </div>
        ))}
      </Card>

      {!data ? <Loading /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.permissions.map((p) => (
            <Card key={p.key} className="overflow-hidden">
              <CardHeader title={p.label} subtitle={p.description} />
              <ul className="divide-y divide-line">
                {p.holders.length === 0 && (
                  <li className="px-5 py-3 text-sm text-gray-500">No staff hold this yet. Administrators always can.</li>
                )}
                {p.holders.map((h) => (
                  <li key={h.id} className="px-5 py-3 flex items-center gap-3">
                    <Avatar name={h.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{h.name}</p>
                      <p className="text-[13px] text-gray-500 truncate">{h.email}</p>
                    </div>
                    <p className="text-[13px] text-gray-500 text-right">
                      {h.granted_by_name ? `Given by ${h.granted_by_name}` : 'Given'}<br />{formatDate(h.granted_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          <Card className="overflow-hidden lg:col-span-2">
            <CardHeader title="Administrators" subtitle="Full access to everything." />
            <div className="p-5 flex flex-wrap gap-3">
              {data.administrators.map((a) => (
                <div key={a.id} className="flex items-center gap-2.5 pr-4">
                  <Avatar name={a.name} size="sm" />
                  <span className="text-sm font-medium text-gray-900">{a.name}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export default PermissionsPanel;
