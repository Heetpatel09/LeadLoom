import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export default function CompanyDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session, user } = useAuth();
  const [company, setCompany] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => api(`/companies/${id}`, { token: session.token }).then((data) => setCompany(data.company)).catch((err) => setError(err.message));
  useEffect(() => { load(); }, [id, session.token]);

  const update = async (payload, path = '') => {
    setSaving(true);
    setError('');
    try {
      const data = await api(`/companies/${id}${path}`, { token: session.token, method: 'PATCH', body: JSON.stringify(payload) });
      setCompany(data.company);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!window.confirm('Hard-delete this archived company? Linked records must already be cleared.')) return;
    setError('');
    try { await api(`/companies/${id}`, { token: session.token, method: 'DELETE' }); navigate('/companies'); }
    catch (err) { setError(err.message); }
  };

  if (!company) return <div className="text-sm text-gray-500">{error || 'Loading company...'}</div>;
  const readOnlyArchived = company.isArchived && user.role !== 'Admin';
  const canModify = !['Marketing Manager'].includes(user.role) && !(readOnlyArchived && !company.deletionStatus?.startsWith('Pending')) && company.deletionStatus !== 'Pending Deletion';
  const canArchive = ['Admin', 'Sales Manager'].includes(user.role) && company.deletionStatus !== 'Pending Deletion';
  const canRequestDeletion = ['Admin', 'Sales Manager'].includes(user.role) && company.isArchived && company.deletionStatus !== 'Pending Deletion';

  return <div className="space-y-5">
    <button onClick={() => navigate('/companies')} className="text-sm text-dark-cyan">← Back to companies</button>
    {error && <div className="border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    <div className="grid gap-5 md:grid-cols-[2fr_1fr]">
      <section className="border border-gray-200 bg-white p-5"><div className="flex items-start justify-between"><div><h1 className="text-2xl font-bold text-charcoal">{company.name}</h1><p className="text-gray-500">{company.website || 'No website'}</p></div><span className="bg-alice-blue px-3 py-1 text-sm">{company.status}</span></div><div className="mt-6 grid gap-4 md:grid-cols-2"><div><p className="text-xs uppercase text-gray-500">Industry</p><p>{company.industry}</p></div><div><p className="text-xs uppercase text-gray-500">Location</p><p>{company.location}</p></div><div><p className="text-xs uppercase text-gray-500">Company size</p><p>{company.companySize || 'Not set'}</p></div><div><p className="text-xs uppercase text-gray-500">Assigned to</p><p>{company.assignedTo?.name || 'Unassigned'}</p></div><div><p className="text-xs uppercase text-gray-500">Employees</p><p className="tabular-nums">{company.employeeCount ?? '-'}</p></div><div><p className="text-xs uppercase text-gray-500">Annual revenue</p><p className="tabular-nums">{company.annualRevenue ?? '-'}</p></div></div></section>
      <aside className="space-y-3 border border-gray-200 p-5"><h2 className="font-bold text-charcoal">Actions</h2><div className="flex justify-between"><span>Intent</span><strong className="tabular-nums">{company.intentScore}</strong></div><div className="flex justify-between"><span>Tier</span><strong>{company.intentTier}</strong></div><div className="flex justify-between"><span>Archive state</span><strong>{company.isArchived ? 'Archived' : 'Active'}</strong></div>{company.deletionStatus !== 'None' && <div className="flex justify-between"><span>Deletion</span><strong>{company.deletionStatus}</strong></div>}
        {canModify && <button disabled={saving} onClick={() => update({ location: prompt('Location', company.location) || company.location })} className="w-full border border-dark-cyan px-3 py-2 text-dark-cyan">Edit Location</button>}
        {canArchive && <button disabled={saving} onClick={() => update({ isArchived: !company.isArchived }, '/archive')} className="w-full border px-3 py-2">{company.isArchived ? 'Restore Company' : 'Archive Company'}</button>}
        {canRequestDeletion && <button disabled={saving} onClick={() => update({}, '/deletion-request')} className="w-full border border-red-300 px-3 py-2 text-red-700">Request Deletion</button>}
        {user.role === 'Admin' && company.isArchived && <button disabled={saving} onClick={remove} className="w-full bg-red-700 px-3 py-2 text-white">Hard Delete</button>}
      </aside>
    </div>
    <section className="grid gap-4 md:grid-cols-3">{['Intent breakdown and timeline','Contacts','Leads and activities'].map((title) => <div key={title} className="border border-dashed border-gray-300 p-5 text-gray-500"><h3 className="font-semibold text-charcoal">{title}</h3><p className="mt-2 text-sm">Ready for the corresponding later module.</p></div>)}</section>
  </div>;
}
