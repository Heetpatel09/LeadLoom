import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  deleteCampaign,
  getCampaignDetails,
  removeCampaignAccount,
  updateCampaignAccountMetrics,
  updateCampaignArchive,
  updateCampaignStatus
} from '../services/campaignApi.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';

const KPI = ({ label, value, suffix = '' }) => <div className="rounded-lg border border-slate-200 bg-white p-4"><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-charcoal">{value}{suffix}</p></div>;

export default function CampaignDetailsPage() {
  const { id } = useParams();
  const { session, user } = useAuth();
  const [details, setDetails] = useState(null);
  const [status, setStatus] = useState('Draft');
  const [metricDrafts, setMetricDrafts] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const canManage = ['Admin', 'Marketing Manager'].includes(user.role);

  const refresh = useCallback(async () => {
    const result = await getCampaignDetails(session.token, id);
    setDetails(result);
    setStatus(result.campaign.status);
    setMetricDrafts(Object.fromEntries(result.associatedAccounts.map((account) => [account.companyId._id, {
      enquiriesCount: account.enquiriesCount,
      convertedLeadsCount: account.convertedLeadsCount
    }])));
  }, [session.token, id]);

  useEffect(() => {
    let active = true;
    getCampaignDetails(session.token, id)
      .then((result) => {
        if (!active) return;
        setDetails(result);
        setStatus(result.campaign.status);
        setMetricDrafts(Object.fromEntries(result.associatedAccounts.map((account) => [account.companyId._id, {
          enquiriesCount: account.enquiriesCount,
          convertedLeadsCount: account.convertedLeadsCount
        }])));
      })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [session.token, id]);

  const saveStatus = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateCampaignStatus(session.token, id, status);
      await refresh();
      setNotice('Campaign status updated.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveMetrics = async (companyId) => {
    setSaving(true);
    setError('');
    try {
      const values = metricDrafts[companyId];
      await updateCampaignAccountMetrics(session.token, id, companyId, {
        enquiriesCount: Number(values.enquiriesCount),
        convertedLeadsCount: Number(values.convertedLeadsCount)
      });
      await refresh();
      setNotice('Campaign account results updated.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const removeAccount = async (companyId) => {
    setSaving(true);
    setError('');
    try {
      await removeCampaignAccount(session.token, id, companyId);
      await refresh();
      setNotice('Company removed from this campaign.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const archive = async () => {
    setSaving(true);
    setError('');
    try {
      await updateCampaignArchive(session.token, id, !details.campaign.isArchived);
      await refresh();
      setNotice(details.campaign.isArchived ? 'Campaign restored.' : 'Campaign archived.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const removeCampaign = async () => {
    if (!window.confirm('Delete this archived campaign and its campaign-account links?')) return;
    setSaving(true);
    setError('');
    try {
      await deleteCampaign(session.token, id);
      window.location.assign('/campaigns');
    } catch (err) { setError(err.message); setSaving(false); }
  };

  if (!details) return <div className="text-sm text-slate-600">{error || 'Loading campaign…'}</div>;
  const { campaign, associatedAccounts, metrics } = details;

  return <div className="space-y-5">
    <Link to="/campaigns" className="text-sm font-medium text-cyan">← Back to campaigns</Link>
    {error && <div role="alert" className="rounded border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    {notice && <div className="rounded border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</div>}
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-3"><h1 className="text-2xl font-bold text-charcoal">{campaign.name}</h1><StatusBadge>{campaign.status}</StatusBadge>{campaign.isArchived && <StatusBadge>Inactive</StatusBadge>}</div><p className="mt-2 max-w-3xl text-sm text-slate-600">{campaign.description || 'No campaign description.'}</p></div>
        {canManage && <div className="flex flex-wrap gap-2"><button onClick={archive} disabled={saving} className="border border-slate-300 text-sm">{campaign.isArchived ? 'Restore campaign' : 'Archive campaign'}</button>{campaign.isArchived && <button onClick={removeCampaign} disabled={saving} className="bg-red-700 text-sm text-white">Delete campaign</button>}</div>}
      </div>
      <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Target industry</p><p>{campaign.targetIndustry || 'Any'}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Target location</p><p>{campaign.targetLocation || 'Any'}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Company sizes</p><p>{campaign.targetCompanySizes?.join(', ') || 'Any'}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Minimum intent</p><p className="tabular-nums">{campaign.minimumIntentScore} / 100</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Campaign period</p><p>{campaign.startDate ? <time dateTime={campaign.startDate}>{new Date(campaign.startDate).toLocaleDateString()}</time> : 'No start'} – {campaign.endDate ? <time dateTime={campaign.endDate}>{new Date(campaign.endDate).toLocaleDateString()}</time> : 'No end'}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Enquiry goal</p><p className="tabular-nums">{campaign.targetEnquiryGoal}</p></div>
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Created by</p><p>{campaign.createdBy?.name || 'Unknown'}</p></div>
      </div>
      {canManage && !campaign.isArchived && <form onSubmit={saveStatus} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4"><label className="text-sm">Campaign status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 min-w-48"><option>Draft</option><option>Active</option><option>Completed</option></select></label><button disabled={saving || status === campaign.status} className="bg-cyan text-white disabled:opacity-40">Update status</button></form>}
    </section>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <KPI label="Targeted companies" value={metrics.totalTargetedCompanies} />
      <KPI label="Contacts targeted" value={metrics.totalContactsTargeted} />
      <KPI label="Enquiries" value={metrics.enquiriesCount} />
      <KPI label="Converted leads" value={metrics.convertedLeadsCount} />
      <KPI label="Conversion rate" value={metrics.conversionRate.toFixed(1)} suffix="%" />
    </section>
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold text-charcoal">Campaign accounts</h2><p className="text-sm text-slate-600">Contacts are counted from current Contact records. Enquiry and conversion totals are campaign-attributed account counters.</p></div>{canManage && <Link to="/campaigns" className="text-sm font-medium text-cyan">Manage audience</Link>}</div>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-alice text-charcoal"><tr><th className="p-3">Company</th><th>Industry</th><th>Location</th><th>Size</th><th>Contacts</th><th>Enquiries</th><th>Converted</th>{canManage && <th>Actions</th>}</tr></thead><tbody>{associatedAccounts.map((account) => {
        const company = account.companyId;
        const draft = metricDrafts[company._id] || { enquiriesCount: account.enquiriesCount, convertedLeadsCount: account.convertedLeadsCount };
        return <tr key={account._id} className="border-t border-slate-100"><td className="p-3 font-medium">{company.name}</td><td>{company.industry}</td><td>{company.location}</td><td>{company.companySize || '—'}</td><td className="tabular-nums">{account.contactsTargeted}</td>{canManage ? <>
          <td><input aria-label={`${company.name} enquiries`} type="number" min="0" value={draft.enquiriesCount} onChange={(event) => setMetricDrafts((current) => ({ ...current, [company._id]: { ...draft, enquiriesCount: event.target.value } }))} className="w-24" /></td>
          <td><input aria-label={`${company.name} converted leads`} type="number" min="0" value={draft.convertedLeadsCount} onChange={(event) => setMetricDrafts((current) => ({ ...current, [company._id]: { ...draft, convertedLeadsCount: event.target.value } }))} className="w-24" /></td>
          <td><div className="flex gap-2"><button onClick={() => saveMetrics(company._id)} disabled={saving} className="bg-cyan px-3 py-1 text-xs text-white">Save</button><button onClick={() => removeAccount(company._id)} disabled={saving} className="border border-slate-300 px-3 py-1 text-xs">Remove</button></div></td>
        </> : <><td className="tabular-nums">{account.enquiriesCount}</td><td className="tabular-nums">{account.convertedLeadsCount}</td></>}</tr>;
      })}</tbody></table>
      {!associatedAccounts.length && <p className="p-8 text-center text-sm text-slate-500">No active companies are currently associated with this campaign.</p>}
      </div>
    </section>
  </div>;
}
