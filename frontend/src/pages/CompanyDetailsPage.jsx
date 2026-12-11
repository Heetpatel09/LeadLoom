import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';

export default function CompanyDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session, user } = useAuth();
  const [company, setCompany] = useState(null);
  const [intent, setIntent] = useState(null);
  const [activities, setActivities] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [activeTab, setActiveTab] = useState('signals');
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
    const activityStart = new Date();
    activityStart.setDate(activityStart.getDate() - 13);
    activityStart.setHours(0, 0, 0, 0);
    const activityQuery = new URLSearchParams({ companyId: id, from: activityStart.toISOString(), limit: '100' });
    api(`/activities?${activityQuery}`, { token: session.token })
      .then((data) => { if (active) setActivities(data.activities); })
      .catch((err) => { if (active) setError(err.message); });
    api(`/contacts?companyId=${id}&limit=100`, { token: session.token })
      .then((data) => { if (active) setContacts(data.contacts); })
      .catch((err) => { if (active) setError(err.message); });
    api(`/leads?companyId=${id}&limit=100`, { token: session.token })
      .then((data) => { if (active) setLeads(data.leads); })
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
  const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const heatmapDays = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (13 - index));
    const key = dayKey(date);
    const count = activities.filter((activity) => dayKey(new Date(activity.timestamp)) === key).length;
    return { date, key, count };
  });
  const tabs = [
    { id: 'signals', label: 'Intent signals' },
    { id: 'contacts', label: `Buying committee (${contacts.length})` },
    { id: 'leads', label: `Leads (${leads.length})` },
    { id: 'activities', label: `Activities (${activities.length})` }
  ];

  return <div className="space-y-5">
    <button onClick={() => navigate('/companies')} className="text-sm text-dark-cyan">← Back to companies</button>
    {error && <div className="border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold text-charcoal">{company.name}</h1><a href={company.website || undefined} target="_blank" rel="noreferrer" className="text-sm text-dark-cyan hover:underline">{company.website || 'No website'}</a></div><StatusBadge>{company.status}</StatusBadge></div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[['Industry', company.industry], ['Location', company.location], ['Company size', company.companySize || 'Not set'], ['Managing Sales Manager', company.assignedManager?.name || 'Unassigned'], ['Sales Representative', company.assignedTo?.name || 'Unassigned'], ['Employees', company.employeeCount ?? '—'], ['Annual revenue', company.annualRevenue == null ? '—' : Number(company.annualRevenue).toLocaleString('en-IN')]].map(([label, value]) => <div key={label}><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-sm font-medium text-charcoal tabular-nums">{value}</p></div>)}
        </div>
        {canAssign && <form onSubmit={saveAssignment} className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:items-end"><label className="flex-1 text-sm">{isAdmin ? 'Assign to Sales Manager' : 'Assign to Sales Representative'}<select value={assignmentValue} onChange={(event) => setAssignmentValue(event.target.value)} disabled={optionsLoading} className="mt-1 w-full border px-3 py-2"><option value="">Unassigned</option>{assignmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name} ({option.assignedCount} {option.assignedCount === 1 ? 'company' : 'companies'})</option>)}</select>{optionsLoading && <span className="text-xs text-gray-500">Loading eligible users...</span>}</label><button type="submit" disabled={saving || optionsLoading} className="bg-dark-cyan px-4 py-2 font-semibold text-white disabled:opacity-50">Save assignment</button></form>}
      </section>
      <aside className="card space-y-3">
        <h2 className="font-semibold text-charcoal">Account intent</h2>
        <div className="flex items-center gap-4">
          <div aria-label={`Intent score ${intent?.intentScore ?? company.intentScore ?? 0} out of 100`} className="grid h-24 w-24 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#2D898B ${Math.max(0, Math.min(100, intent?.intentScore ?? company.intentScore ?? 0))}%, #DBEEFA 0)` }}>
            <div className="grid h-[4.25rem] w-[4.25rem] place-items-center rounded-full bg-white text-xl font-semibold tabular-nums text-charcoal">{intent?.intentScore ?? company.intentScore ?? 0}</div>
          </div>
          <div><StatusBadge>{intent?.intentTier || company.intentTier || 'Low Intent'}</StatusBadge><p className="mt-2 text-xs text-slate-500">Score updates on session finalization.</p></div>
        </div>
        <p className="text-xs tabular-nums text-slate-500">{intent?.cooldown?.resetPending ? 'Cooldown elapsed; score remains stored until new activity is finalized.' : `Cooldown: ${intent?.cooldown?.minutes ?? 30} minutes`}{intent?.lastScoredAt ? ` · Last scored ${new Date(intent.lastScoredAt).toLocaleString()}` : ''}</p>
        <div className="border-t border-slate-100 pt-3"><p className="text-sm"><span className="text-slate-500">Account status:</span> <StatusBadge>{company.isArchived ? 'Inactive' : 'Active'}</StatusBadge></p>{company.deletionStatus !== 'None' && <p className="mt-2 text-sm"><span className="text-slate-500">Deletion:</span> {company.deletionStatus}</p>}</div>
        {canModify && <button disabled={saving} onClick={() => update({ location: prompt('Location', company.location) || company.location })} className="w-full border border-dark-cyan px-3 py-2 text-dark-cyan">Edit Location</button>}
        {canArchive && <button disabled={saving} onClick={() => update({ isArchived: !company.isArchived }, '/archive')} className="w-full border px-3 py-2">{company.isArchived ? 'Restore Company' : 'Archive Company'}</button>}
        {canRequestDeletion && <button disabled={saving} onClick={() => update({}, '/deletion-request')} className="w-full border border-red-300 px-3 py-2 text-red-700">Request Deletion</button>}
        {user.role === 'Admin' && company.isArchived && <button disabled={saving} onClick={remove} className="w-full bg-red-700 px-3 py-2 text-white">Hard Delete</button>}
      </aside>
    </div>
    <section className="card">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-semibold text-charcoal">Engagement activity</h2><p className="mt-1 text-sm text-slate-500">Daily visitor signals over the last 14 days.</p></div><span className="text-xs tabular-nums text-slate-500">{activities.length} recent signals loaded</span></div>
      <div className="mt-4 grid grid-cols-7 gap-2 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
        {heatmapDays.map(({ date, key, count }) => <div key={key} title={`${date.toLocaleDateString()}: ${count} signals`} className={`h-9 rounded-md border border-cyan/10 ${count === 0 ? 'bg-alice/45' : count < 3 ? 'bg-cyan/30' : count < 6 ? 'bg-cyan/60' : 'bg-dark-cyan'}`} aria-label={`${date.toLocaleDateString()}: ${count} signals`} />)}
      </div>
      <div className="mt-2 flex justify-between text-xs tabular-nums text-slate-500"><span>{heatmapDays[0].date.toLocaleDateString()}</span><span>{heatmapDays.at(-1).date.toLocaleDateString()}</span></div>
    </section>
    <section className="overflow-hidden rounded-xl border border-slate-200/70 bg-white shadow-sm">
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3 pt-2" role="tablist" aria-label="Company account panels">
        {tabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`shrink-0 rounded-none border-b-2 px-4 py-3 text-sm ${activeTab === tab.id ? 'border-dark-cyan font-semibold text-dark-cyan' : 'border-transparent text-slate-500 hover:text-charcoal'}`}>{tab.label}</button>)}
      </div>
      <div className="p-5">
        {activeTab === 'signals' && <>
          <h3 className="font-semibold text-charcoal">Score breakdown</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{(intent?.breakdown || []).map((item) => <div key={item.eventType} className="flex items-center justify-between rounded-lg bg-alice/50 px-3 py-2 text-sm"><span>{item.eventType}</span><span className="tabular-nums font-semibold">{item.points} pts <span className="font-normal text-slate-500">({item.activityCount})</span></span></div>)}</div>
          <h3 className="mt-6 font-semibold text-charcoal">Chronological intent signal timeline</h3>
          {intent?.timeline?.length ? <ol className="mt-3 space-y-3">{intent.timeline.map((item) => <li key={item.id} className="flex gap-3 border-l-2 border-dark-cyan pl-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.eventType} <span className="font-normal text-slate-500">· {item.visitedPage}</span></p><p className="text-xs tabular-nums text-slate-500">{new Date(item.timestamp).toLocaleString()}{item.contributesToCurrentScore ? ' · contributes to current score' : item.scored ? ' · scored in a previous cycle' : ' · awaiting session close'}</p></div><span className="whitespace-nowrap text-sm font-semibold tabular-nums text-dark-cyan">{item.scored ? `+${item.points}` : `up to ${item.potentialPoints}`} pts</span></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No intent activity recorded.</p>}
        </>}
        {activeTab === 'contacts' && (contacts.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{contacts.map((contact) => <article key={contact._id} className="rounded-lg border border-slate-200 p-4"><h3 className="font-semibold">{contact.firstName} {contact.lastName}</h3><p className="text-sm text-slate-500">{contact.designation || 'Contact'}</p><a className="mt-2 block text-sm text-dark-cyan hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>{contact.phone && <p className="mt-1 text-sm tabular-nums">{contact.phone}</p>}</article>)}</div> : <p className="text-sm text-slate-500">No contacts are associated with this company.</p>)}
        {activeTab === 'leads' && (leads.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-alice text-charcoal"><tr><th className="p-3">Lead</th><th>Status</th><th>Assigned</th><th className="tabular-nums">Value</th><th>Follow-up</th></tr></thead><tbody>{leads.map((lead) => <tr key={lead._id} className="border-t border-slate-100"><td className="p-3 font-medium">{lead.title}</td><td><StatusBadge>{lead.stage}</StatusBadge></td><td>{lead.assignedTo?.name || 'Unassigned'}</td><td className="tabular-nums">{Number(lead.estimatedValue || 0).toLocaleString('en-IN')}</td><td className="tabular-nums">{lead.followUpDate ? new Date(lead.followUpDate).toLocaleDateString() : '—'}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">No leads are associated with this company.</p>)}
        {activeTab === 'activities' && (activities.length ? <ol className="space-y-3">{activities.map((activity) => <li key={activity._id} className="flex gap-3 border-l-2 border-dark-cyan pl-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{activity.eventType}</p><p className="text-xs text-slate-500">{activity.visitedPage}</p></div><time className="shrink-0 text-xs tabular-nums text-slate-500">{new Date(activity.timestamp).toLocaleString()}</time></li>)}</ol> : <p className="text-sm text-slate-500">No website activity recorded.</p>)}
      </div>
    </section>
  </div>;
}
