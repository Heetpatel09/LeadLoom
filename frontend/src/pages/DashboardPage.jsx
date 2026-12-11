import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import StatCard from '../components/ui/StatCard.jsx';

const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const formatNumber = (value) => numberFormat.format(value || 0);
const formatRate = (value) => `${Number(value || 0).toFixed(1)}%`;
const formatMonthLabel = (value) => {
  if (typeof value !== 'string') return value == null ? '' : String(value);
  const match = /^(?:(\d{4})-)?(0[1-9]|1[0-2])$/.exec(value);
  if (!match) return value;
  return `${MONTH_NAMES[Number(match[2]) - 1]}${match[1] ? ` ${match[1]}` : ''}`;
};

const KPI_CARDS = [
  ['Total Companies', 'totalCompanies'],
  ['Total Contacts', 'totalContacts'],
  ['Total Leads', 'totalLeads'],
  ['High Intent Accounts', 'highIntentAccounts'],
  ['Active Campaigns', 'activeCampaigns'],
  ['Converted Leads', 'convertedLeads'],
  ['Conversion Rate', 'conversionRate', 'rate'],
  ['Revenue Pipeline', 'revenuePipeline']
];

function ChartCard({ title, items, label, value, detail, formatLabel = (itemLabel) => itemLabel, emptyText = 'No data in this scope.' }) {
  const maximum = Math.max(1, ...items.map((item) => item[value] || 0));
  return <section className="rounded-xl border border-slate-200/70 bg-white p-5 shadow-sm">
    <h2 className="font-semibold text-charcoal">{title}</h2>
    {items.length ? <ul className="mt-4 space-y-3">
      {items.map((item, index) => <li key={item.id || item[label] || `${title}-${index}`}>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate tabular-nums text-slate-700">{formatLabel(item[label])}</span>
          <span className="tabular-nums whitespace-nowrap font-medium text-charcoal">{formatNumber(item[value])}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-alice">
          <div className="h-full rounded-full bg-dark-cyan" style={{ width: `${item[value] ? Math.max(3, (item[value] / maximum) * 100) : 0}%` }} />
        </div>
        {detail && <p className="mt-1 text-xs tabular-nums text-slate-500">{detail(item)}</p>}
      </li>)}
    </ul> : <p className="mt-4 text-sm text-slate-500">{emptyText}</p>}
  </section>;
}

export default function DashboardPage() {
  const { session, user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api('/analytics/dashboard', { token: session.token })
      .then((data) => { if (active) setDashboard(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session.token]);

  const kpis = dashboard?.kpis;
  const charts = dashboard?.charts;
  const chartCards = charts ? {
    leads: <ChartCard title="Leads by status" items={charts.leadsByStatus} label="status" value="count" />,
    industries: <ChartCard title="Companies by industry" items={charts.companiesByIndustry} label="industry" value="count" />,
    monthly: <ChartCard title="Monthly lead generation" items={charts.monthlyLeadGeneration} label="month" value="count" formatLabel={formatMonthLabel} />,
    campaigns: <ChartCard title="Campaign performance" items={charts.campaignPerformance} label="name" value="enquiries" detail={(campaign) => `${campaign.status} · ${formatNumber(campaign.conversions)} conversions · ${formatRate(campaign.conversionRate)}`} emptyText="No visible campaigns." />,
    sales: <ChartCard title="Sales representative performance" items={charts.salesRepresentativePerformance} label="name" value="totalLeads" detail={(rep) => `${formatNumber(rep.convertedLeads)} converted · ${formatRate(rep.conversionRate)}`} emptyText="No representative performance is available for this role." />
  } : {};
  const chartOrder = {
    Admin: ['leads', 'industries', 'monthly', 'sales', 'campaigns'],
    'Sales Manager': ['sales', 'monthly', 'leads', 'industries', 'campaigns'],
    'Sales Representative': ['leads', 'monthly', 'sales', 'industries', 'campaigns'],
    'Marketing Manager': ['campaigns', 'industries', 'monthly', 'sales', 'leads']
  }[user.role] || ['leads', 'industries', 'monthly', 'sales', 'campaigns'];

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">Analytics dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Live account and pipeline metrics for your permitted scope.</p>
      </div>
      <span className="rounded-full border border-cyan/20 bg-white px-3 py-1.5 text-sm font-medium text-dark-cyan">{user.role} scope</span>
    </div>
    {error && <div role="alert" className="rounded border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    {loading && !dashboard && <p className="rounded-lg bg-white p-6 text-sm text-slate-600">Loading dashboard analytics…</p>}
    {dashboard && <>
      <section aria-label="Key performance indicators" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {KPI_CARDS.map(([title, key, kind]) => <StatCard key={key} label={title} value={kind === 'rate' ? formatRate(kpis[key]) : formatNumber(kpis[key])} detail={key === 'revenuePipeline' ? 'Value unit follows the lead records.' : undefined} />)}
      </section>
      <section aria-label="Analytics charts" className="grid gap-4 xl:grid-cols-2">
        {chartOrder.map((key, index) => <div key={key} className={index === chartOrder.length - 1 ? 'xl:col-span-2' : undefined}>{chartCards[key]}</div>)}
      </section>
    </>}
  </div>;
}
