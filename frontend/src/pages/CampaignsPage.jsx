import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  addCampaignAudience,
  createCampaign,
  getCampaignAudience,
  listCampaigns,
  updateCampaign,
  updateCampaignArchive
} from '../services/campaignApi.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';

const EMPTY_CAMPAIGN = {
  name: '',
  description: '',
  targetIndustry: '',
  targetLocation: '',
  targetCompanySizes: [],
  minimumIntentScore: 0,
  startDate: '',
  endDate: '',
  status: 'Draft',
  targetEnquiryGoal: 5
};
const SIZE_OPTIONS = ['Small', 'Medium', 'Large'];
const dateInputValue = (value) => value ? new Date(value).toISOString().slice(0, 10) : '';

function CampaignForm({ initial, onCancel, onSave, saving }) {
  const [form, setForm] = useState(initial || EMPTY_CAMPAIGN);
  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const toggleSize = (size) => setField('targetCompanySizes', form.targetCompanySizes.includes(size)
    ? form.targetCompanySizes.filter((item) => item !== size)
    : [...form.targetCompanySizes, size]);
  const submit = (event) => {
    event.preventDefault();
    onSave({
      ...form,
      minimumIntentScore: Number(form.minimumIntentScore),
      targetEnquiryGoal: Number(form.targetEnquiryGoal),
      startDate: form.startDate || null,
      endDate: form.endDate || null
    });
  };

  return <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
    <form onSubmit={submit} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-auto rounded-lg bg-white p-6 shadow-xl">
      <h2 className="text-xl font-bold text-charcoal">{initial ? 'Edit campaign' : 'Create campaign'}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm md:col-span-2">Name<input required maxLength={180} value={form.name} onChange={(event) => setField('name', event.target.value)} className="mt-1" /></label>
        <label className="text-sm md:col-span-2">Description<textarea rows="3" value={form.description} onChange={(event) => setField('description', event.target.value)} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
        <label className="text-sm">Target industry<input value={form.targetIndustry} onChange={(event) => setField('targetIndustry', event.target.value)} placeholder="Jewellery" className="mt-1" /></label>
        <label className="text-sm">Target location<input value={form.targetLocation} onChange={(event) => setField('targetLocation', event.target.value)} placeholder="India" className="mt-1" /></label>
        <fieldset className="text-sm md:col-span-2"><legend>Target company sizes</legend><div className="mt-2 flex gap-4">{SIZE_OPTIONS.map((size) => <label key={size} className="flex items-center gap-2"><input type="checkbox" checked={form.targetCompanySizes.includes(size)} onChange={() => toggleSize(size)} className="h-4 w-4" />{size}</label>)}</div></fieldset>
        <label className="text-sm">Minimum intent score<input type="number" min="0" max="100" value={form.minimumIntentScore} onChange={(event) => setField('minimumIntentScore', event.target.value)} className="mt-1" /></label>
        <label className="text-sm">Target enquiry goal<input type="number" min="0" value={form.targetEnquiryGoal} onChange={(event) => setField('targetEnquiryGoal', event.target.value)} className="mt-1" /></label>
        <label className="text-sm">Start date<input type="date" value={dateInputValue(form.startDate)} onChange={(event) => setField('startDate', event.target.value)} className="mt-1" /></label>
        <label className="text-sm">End date<input type="date" value={dateInputValue(form.endDate)} onChange={(event) => setField('endDate', event.target.value)} className="mt-1" /></label>
        {initial && <label className="text-sm">Status<select value={form.status} onChange={(event) => setField('status', event.target.value)} className="mt-1"><option>Draft</option><option>Active</option><option>Completed</option></select></label>}
      </div>
      <div className="flex justify-end gap-2"><button type="button" onClick={onCancel} className="border border-slate-300">Cancel</button><button type="submit" disabled={saving} className="bg-cyan text-white disabled:opacity-50">{saving ? 'Saving…' : initial ? 'Save changes' : 'Create campaign'}</button></div>
    </form>
  </div>;
}

export default function CampaignsPage() {
  const { session, user } = useAuth();
  const canManage = ['Admin', 'Marketing Manager'].includes(user.role);
  const [campaigns, setCampaigns] = useState([]);
  const [filters, setFilters] = useState({ status: 'All', search: '', isArchived: 'false' });
  const [formCampaign, setFormCampaign] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [audienceCampaign, setAudienceCampaign] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [candidatePage, setCandidatePage] = useState(1);
  const [candidatePagination, setCandidatePagination] = useState(null);
  const [audienceVersion, setAudienceVersion] = useState(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const data = await listCampaigns(session.token, filters);
    setCampaigns(data.campaigns);
  }, [session.token, filters]);

  useEffect(() => {
    let active = true;
    listCampaigns(session.token, filters)
      .then((data) => { if (active) setCampaigns(data.campaigns); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [session.token, filters]);

  useEffect(() => {
    if (!audienceCampaign) return undefined;
    let active = true;
    setLoading(true);
    getCampaignAudience(session.token, audienceCampaign._id, candidatePage)
      .then((data) => {
        if (!active) return;
        setCandidates(data.companies);
        setCandidatePagination(data.pagination);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session.token, audienceCampaign, candidatePage, audienceVersion]);

  const save = async (payload) => {
    setSaving(true);
    setError('');
    try {
      if (formCampaign) await updateCampaign(session.token, formCampaign._id, payload);
      else await createCampaign(session.token, payload);
      setShowForm(false);
      setFormCampaign(null);
      await refresh();
      setNotice(formCampaign ? 'Campaign updated.' : 'Campaign created.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const openAudience = (campaign) => {
    setError('');
    setAudienceCampaign(campaign);
    setCandidatePage(1);
    setSelectedIds([]);
    setCandidates([]);
  };

  const addAudience = async (payload) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await addCampaignAudience(session.token, audienceCampaign._id, payload);
      setNotice(`${result.added} companies added; ${result.alreadyPresent} were already in this campaign.`);
      setSelectedIds([]);
      setAudienceVersion((version) => version + 1);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const toggleSelected = (id) => setSelectedIds((current) => current.includes(id)
    ? current.filter((value) => value !== id)
    : [...current, id]);

  const toggleArchive = async (campaign) => {
    setError('');
    try {
      await updateCampaignArchive(session.token, campaign._id, !campaign.isArchived);
      await refresh();
    } catch (err) { setError(err.message); }
  };

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-charcoal">Marketing campaigns</h1><p className="text-sm text-slate-600">{campaigns.length} campaigns</p></div>
      {canManage && <button onClick={() => { setFormCampaign(null); setShowForm(true); }} className="bg-cyan font-semibold text-white">+ Create campaign</button>}
    </div>
    {error && <div role="alert" className="rounded border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    {notice && <div className="rounded border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</div>}
    <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-[minmax(180px,1fr)_200px_180px]">
      <input aria-label="Search campaigns" value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search campaigns" />
      <select aria-label="Filter by campaign status" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}><option>All</option><option>Draft</option><option>Active</option><option>Completed</option></select>
      {canManage && <select aria-label="Filter archived campaigns" value={filters.isArchived} onChange={(event) => setFilters((current) => ({ ...current, isArchived: event.target.value }))}><option value="false">Active campaigns</option><option value="true">Archived campaigns</option></select>}
    </div>
    {campaigns.length ? <div className="grid gap-4 md:grid-cols-2">{campaigns.map((campaign) => <article key={campaign._id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-charcoal">{campaign.name}</h2><p className="mt-1 text-sm text-slate-600">{campaign.description || 'No description'}</p></div><StatusBadge>{campaign.status}</StatusBadge></div>
      <p className="mt-4 text-sm text-slate-700">Audience: {campaign.targetIndustry || 'Any industry'} · {campaign.targetLocation || 'Any location'} · {campaign.targetCompanySizes?.join(', ') || 'Any size'} · Intent ≥ <span className="tabular-nums">{campaign.minimumIntentScore}</span></p>
      <p className="mt-1 text-xs text-slate-500">{campaign.startDate ? <time dateTime={campaign.startDate}>{new Date(campaign.startDate).toLocaleDateString()}</time> : 'No start date'} – {campaign.endDate ? <time dateTime={campaign.endDate}>{new Date(campaign.endDate).toLocaleDateString()}</time> : 'No end date'}{campaign.isArchived ? ' · Archived' : ''}</p>
      <div className="mt-4 flex flex-wrap gap-2"><Link to={`/campaigns/${campaign._id}`} className="rounded bg-cyan px-3 py-2 text-sm font-medium text-white">View details</Link>
        {canManage && <><button onClick={() => { setFormCampaign({ ...campaign, startDate: campaign.startDate || '', endDate: campaign.endDate || '' }); setShowForm(true); }} disabled={campaign.isArchived} className="border border-cyan px-3 py-2 text-sm text-cyan disabled:opacity-40">Edit</button><button onClick={() => openAudience(campaign)} disabled={campaign.isArchived} className="border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">Manage audience</button><button onClick={() => toggleArchive(campaign)} className="border border-slate-300 px-3 py-2 text-sm">{campaign.isArchived ? 'Restore' : 'Archive'}</button></>}
      </div>
    </article>)}</div> : <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">No campaigns match these filters.</div>}
    {showForm && <CampaignForm initial={formCampaign} saving={saving} onCancel={() => { setShowForm(false); setFormCampaign(null); }} onSave={save} />}
    {audienceCampaign && <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"><section className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-lg bg-white p-5 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-charcoal">Audience: {audienceCampaign.name}</h2><p className="mt-1 text-sm text-slate-600">Only non-archived companies matching the saved criteria are eligible.</p></div><button onClick={() => setAudienceCampaign(null)} className="border border-slate-300">Close</button></div>
      <p className="mt-3 rounded bg-alice px-3 py-2 text-sm">Industry: {audienceCampaign.targetIndustry || 'Any'} · Location: {audienceCampaign.targetLocation || 'Any'} · Sizes: {audienceCampaign.targetCompanySizes?.join(', ') || 'Any'} · Minimum intent: <span className="tabular-nums">{audienceCampaign.minimumIntentScore}</span></p>
      <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => addAudience({ companyIds: selectedIds })} disabled={!selectedIds.length || saving} className="bg-cyan text-white disabled:opacity-40">Add selected ({selectedIds.length})</button><button onClick={() => addAudience({ allMatching: true })} disabled={saving} className="border border-cyan text-cyan disabled:opacity-40">Add all matching ({candidatePagination?.total ?? 0})</button></div>
      <div className="mt-4 overflow-x-auto rounded border border-slate-200"><table className="w-full text-left text-sm"><thead className="bg-alice text-charcoal"><tr><th className="p-3">Select</th><th>Company</th><th>Industry</th><th>Location</th><th>Size</th><th>Intent</th></tr></thead><tbody>{candidates.map((company) => <tr key={company._id} className="border-t border-slate-100"><td className="p-3"><input type="checkbox" aria-label={`Select ${company.name}`} checked={company.alreadySelected || selectedIds.includes(company._id)} disabled={company.alreadySelected} onChange={() => toggleSelected(company._id)} className="h-4 w-4" /></td><td className="font-medium">{company.name}{company.alreadySelected && <span className="ml-2 text-xs text-slate-500">Added</span>}</td><td>{company.industry}</td><td>{company.location}</td><td>{company.companySize || '—'}</td><td className="tabular-nums">{company.intentScore}</td></tr>)}</tbody></table>
        {!candidates.length && <p className="p-6 text-center text-sm text-slate-500">{loading ? 'Loading audience…' : 'No eligible companies match this campaign.'}</p>}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm"><span>{candidatePagination?.total ?? 0} matching companies · Page {candidatePagination?.page ?? 1} of {candidatePagination?.totalPages || 1}</span><div className="flex gap-2"><button disabled={candidatePage <= 1 || loading} onClick={() => setCandidatePage((page) => page - 1)} className="border border-slate-300 disabled:opacity-40">Previous</button><button disabled={candidatePage >= (candidatePagination?.totalPages || 1) || loading} onClick={() => setCandidatePage((page) => page + 1)} className="border border-slate-300 disabled:opacity-40">Next</button></div></div>
    </section></div>}
  </div>;
}
