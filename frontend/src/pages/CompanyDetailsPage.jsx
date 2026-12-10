import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export default function CompanyDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session, user } = useAuth();
  const [company, setCompany] = useState(null);
  const [intent, setIntent] = useState(null);
  const [activities, setActivities] = useState([]);
  const [assignmentOptions, setAssignmentOptions] = useState([]);
  const [assignmentValue, setAssignmentValue] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api(`/companies/${id}`, { token: session.token })
      .then((data) => {
        if (!active) return;
        setCompany(data.company);
        setAssignmentValue(user.role === 'Admin' ? data.company.assignedManager?._id || '' : data.company.assignedTo?._id || '');
      })
      .catch((err) => { if (active) setError(err.message); });
    api(`/companies/${id}/intent`, { token: session.token })
      .then((data) => { if (active) setIntent(data.intent); })
      .catch((err) => { if (active) setError(err.message); });
    api(`/activities?companyId=${id}&limit=50`, { token: session.token })
      .then((data) => { if (active) setActivities(data.activities); })
      .catch((err) => { if (active) setError(err.message); });
    if (['Admin', 'Sales Manager'].includes(user.role)) {
      setOptionsLoading(true);
      api('/companies/assignment-options', { token: session.token })
        .then((data) => { if (active) setAssignmentOptions(data.options); })
        .catch((err) => { if (active) setError(err.message); })
        .finally(() => { if (active) setOptionsLoading(false); });
    }
    return () => { active = false; };
  }, [id, session.token, user.role]);

  const update = async (payload, path = '') => {
    setSaving(true);
    setError('');
    try {
      const data = await api(`/companies/${id}${path}`, { token: session.token, method: 'PATCH', body: JSON.stringify(payload) });
      setCompany(data.company);
      if (payload.assignedManager !== undefined) setAssignmentValue(data.company.assignedManager?._id || '');
      if (payload.assignedTo !== undefined) setAssignmentValue(data.company.assignedTo?._id || '');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveAssignment = (event) => {
    event.preventDefault();
    const field = user.role === 'Admin' ? 'assignedManager' : 'assignedTo';
    update({ [field]: assignmentValue || null });
  };

  const remove = async () => {
    if (!window.confirm('Hard-delete this archived company? Linked records must already be cleared.')) return;
    setError('');
    try { await api(`/companies/${id}`, { token: session.token, method: 'DELETE' }); navigate('/companies'); }
    catch (err) { setError(err.message); }
  };

  if (!company) return <div className="text-sm text-gray-500">{error || 'Loading company...'}</div>;
  const canModify = user.role === 'Admin' ||
    (user.role === 'Sales Manager' && !company.isArchived && company.deletionStatus !== 'Pending Deletion') ||
    (user.role === 'Sales Representative' && !company.isArchived && company.deletionStatus !== 'Pending Deletion');
  const canArchive = ['Admin', 'Sales Manager'].includes(user.role) && company.deletionStatus !== 'Pending Deletion';
  const canRequestDeletion = ['Admin', 'Sales Manager'].includes(user.role) && company.isArchived && company.deletionStatus !== 'Pending Deletion';
  const canAssign = user.role === 'Admin' || (user.role === 'Sales Manager' && !company.isArchived && company.deletionStatus !== 'Pending Deletion');
  const isAdmin = user.role === 'Admin';

  return <div className="space-y-5">
    <button onClick={() => navigate('/companies')} className="text-sm text-dark-cyan">← Back to companies</button>
    {error && <div className="border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    <div className="grid gap-5 md:grid-cols-[2fr_1fr]">
      <section className="border border-gray-200 bg-white p-5"><div className="flex items-start justify-between"><div><h1 className="text-2xl font-bold text-charcoal">{company.name}</h1><p className="text-gray-500">{company.website || 'No website'}</p></div><span className="bg-alice-blue px-3 py-1 text-sm">{company.status}</span></div><div className="mt-6 grid gap-4 md:grid-cols-2"><div><p className="text-xs uppercase text-gray-500">Industry</p><p>{company.industry}</p></div><div><p className="text-xs uppercase text-gray-500">Location</p><p>{company.location}</p></div><div><p className="text-xs uppercase text-gray-500">Company size</p><p>{company.companySize || 'Not set'}</p></div><div><p className="text-xs uppercase text-gray-500">Managing Sales Manager</p><p>{company.assignedManager?.name || 'Unassigned'}</p></div><div><p className="text-xs uppercase text-gray-500">Sales Representative</p><p>{company.assignedTo?.name || 'Unassigned'}</p></div><div><p className="text-xs uppercase text-gray-500">Employees</p><p className="tabular-nums">{company.employeeCount ?? '-'}</p></div><div><p className="text-xs uppercase text-gray-500">Annual revenue</p><p className="tabular-nums">{company.annualRevenue ?? '-'}</p></div></div>
        {canAssign && <form onSubmit={saveAssignment} className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:items-end"><label className="flex-1 text-sm">{isAdmin ? 'Assign to Sales Manager' : 'Assign to Sales Representative'}<select value={assignmentValue} onChange={(event) => setAssignmentValue(event.target.value)} disabled={optionsLoading} className="mt-1 w-full border px-3 py-2"><option value="">Unassigned</option>{assignmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name} ({option.assignedCount} {option.assignedCount === 1 ? 'company' : 'companies'})</option>)}</select>{optionsLoading && <span className="text-xs text-gray-500">Loading eligible users...</span>}</label><button type="submit" disabled={saving || optionsLoading} className="bg-dark-cyan px-4 py-2 font-semibold text-white disabled:opacity-50">Save assignment</button></form>}
      </section>
      <aside className="space-y-3 border border-gray-200 p-5"><h2 className="font-bold text-charcoal">Actions</h2><div className="flex justify-between"><span>Intent</span><strong className="tabular-nums">{company.intentScore}</strong></div><div className="flex justify-between"><span>Tier</span><strong>{company.intentTier}</strong></div><div className="flex justify-between"><span>Archive state</span><strong>{company.isArchived ? 'Archived' : 'Active'}</strong></div>{company.deletionStatus !== 'None' && <div className="flex justify-between"><span>Deletion</span><strong>{company.deletionStatus}</strong></div>}
        {canModify && <button disabled={saving} onClick={() => update({ location: prompt('Location', company.location) || company.location })} className="w-full border border-dark-cyan px-3 py-2 text-dark-cyan">Edit Location</button>}
        {canArchive && <button disabled={saving} onClick={() => update({ isArchived: !company.isArchived }, '/archive')} className="w-full border px-3 py-2">{company.isArchived ? 'Restore Company' : 'Archive Company'}</button>}
        {canRequestDeletion && <button disabled={saving} onClick={() => update({}, '/deletion-request')} className="w-full border border-red-300 px-3 py-2 text-red-700">Request Deletion</button>}
        {user.role === 'Admin' && company.isArchived && <button disabled={saving} onClick={remove} className="w-full bg-red-700 px-3 py-2 text-white">Hard Delete</button>}
      </aside>
    </div>
    <section className="grid gap-4 md:grid-cols-2">
      <div className="border border-gray-200 bg-white p-5 md:col-span-2"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-charcoal">Buying intent score</h3><p className="mt-1 text-sm text-gray-500">Score updates when a visitor session is finalized.</p></div><div className="flex items-center gap-3"><strong className="text-2xl tabular-nums text-charcoal">{intent?.intentScore ?? company.intentScore ?? 0}</strong><span className="rounded-full bg-alice-blue px-3 py-1 text-sm font-semibold text-dark-cyan">{intent?.intentTier || company.intentTier}</span></div></div>
        <p className="mt-3 text-xs text-gray-500">{intent?.cooldown?.resetPending ? 'Cooldown elapsed; score remains stored until new activity is finalized.' : `Cooldown: ${intent?.cooldown?.minutes ?? 30} minutes`}{intent?.lastScoredAt ? ` · Last scored ${new Date(intent.lastScoredAt).toLocaleString()}` : ''}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{(intent?.breakdown || []).map((item) => <div key={item.eventType} className="flex items-center justify-between rounded bg-alice-blue/50 px-3 py-2 text-sm"><span>{item.eventType}</span><span className="tabular-nums font-semibold text-charcoal">{item.points} pts <span className="font-normal text-gray-500">({item.activityCount})</span></span></div>)}</div>
        <h4 className="mt-5 font-semibold text-charcoal">Chronological intent activity</h4>
        {intent?.timeline?.length ? <ol className="mt-3 space-y-3">{intent.timeline.map((item) => <li key={item.id} className="flex gap-3 border-l-2 border-dark-cyan pl-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.eventType} <span className="font-normal text-gray-500">· {item.visitedPage}</span></p><p className="text-xs text-gray-500">{new Date(item.timestamp).toLocaleString()}{item.contributesToCurrentScore ? ' · contributes to current score' : item.scored ? ' · scored in a previous cycle' : ' · awaiting session close'}</p></div><span className="whitespace-nowrap text-sm tabular-nums font-semibold text-dark-cyan">{item.scored ? `+${item.points}` : `up to ${item.potentialPoints}`} pts</span></li>)}</ol> : <p className="mt-2 text-sm text-gray-500">No intent activity recorded.</p>}
      </div>
      <div className="border border-dashed border-gray-300 p-5 text-gray-500"><h3 className="font-semibold text-charcoal">Contacts</h3><p className="mt-2 text-sm">Manage contacts from the Contacts workspace.</p></div>
      <div className="border border-gray-200 bg-white p-5"><h3 className="font-semibold text-charcoal">Website activity</h3>
        {activities.length ? <ol className="mt-3 space-y-3">{activities.map((activity) => <li key={activity._id} className="border-l-2 border-dark-cyan pl-3"><p className="text-sm font-medium">{activity.eventType}</p><p className="text-xs text-gray-500">{activity.visitedPage} · {new Date(activity.timestamp).toLocaleString()}</p></li>)}</ol> : <p className="mt-2 text-sm text-gray-500">No website activity recorded.</p>}
      </div>
    </section>
  </div>;
}
