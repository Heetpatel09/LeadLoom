import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import DataTable from '../components/ui/DataTable.jsx';
import FilterSortToolbar from '../components/ui/FilterSortToolbar.jsx';
import Modal from '../components/ui/Modal.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

const emptyCompany = { name: '', website: '', industry: '', location: '', employeeCount: '', annualRevenue: '', companySize: '', status: 'Prospect', assignedManager: '', assignedTo: '', initialContact: { firstName: '', lastName: '', email: '', phone: '', designation: '' } };

export default function CompaniesPage() {
  const { session, user } = useAuth();
  const [searchParams] = useSearchParams();
  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState(() => ({ search: '', industry: '', location: '', companySize: '', status: '', isArchived: searchParams.get('isArchived') || 'false', sort: 'createdAt', order: 'desc', companyId: searchParams.get('companyId') || '', intentTier: searchParams.get('intentTier') || '' }));
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [assignmentCompany, setAssignmentCompany] = useState(null);
  const [assignmentValue, setAssignmentValue] = useState('');
  const [form, setForm] = useState(emptyCompany);
  const [assignmentOptions, setAssignmentOptions] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [listVersion, setListVersion] = useState(0);

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(filters.search), 300); return () => clearTimeout(timer); }, [filters.search]);

  useEffect(() => {
    const companyId = searchParams.get('companyId') || '';
    const intentTier = searchParams.get('intentTier') || '';
    const isArchived = searchParams.get('isArchived') || 'false';
    setFilters((current) => ({ ...current, companyId, intentTier, isArchived }));
    setPagination((current) => ({ ...current, page: 1 }));
  }, [searchParams]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('search', debouncedSearch);
    ['industry', 'location', 'companySize', 'status', 'isArchived', 'sort', 'order', 'companyId', 'intentTier'].forEach((key) => {
      if (filters[key]) params.set(key, filters[key]);
    });
    params.set('page', String(pagination.page));
    params.set('limit', String(pagination.limit));
    api(`/companies?${params}`, { token: session.token }).then((data) => {
      setCompanies(data.companies);
      setPagination(data.pagination);
    }).catch((err) => setError(err.message));
  }, [session.token, debouncedSearch, filters, pagination.page, pagination.limit, listVersion]);

  const canCreate = ['Admin', 'Sales Manager'].includes(user.role);
  const canFilterArchived = ['Admin', 'Sales Manager'].includes(user.role);
  const isAdmin = user.role === 'Admin';
  const canAssign = ['Admin', 'Sales Manager'].includes(user.role);
  const highIntentSelected = filters.intentTier === 'High Intent';

  const columns = [
    { key: 'name', label: 'Company', render: (company) => <Link to={`/companies/${company._id}`} className="font-semibold text-dark-cyan hover:underline">{company.name}</Link> },
    { key: 'industry', label: 'Industry' },
    { key: 'location', label: 'Location' },
    { key: 'status', label: 'Status', render: (company) => <StatusBadge>{company.status}</StatusBadge> },
    { key: 'intent', label: 'Intent', className: 'tabular-nums', render: (company) => <div className="min-w-32">
      <div className="flex items-center justify-between gap-2"><span className="font-semibold tabular-nums">{company.intentScore ?? 0}</span><StatusBadge>{company.intentTier || 'Low Intent'}</StatusBadge></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-alice"><div className="h-full rounded-full bg-dark-cyan" style={{ width: `${Math.min(100, Math.max(0, Number(company.intentScore) || 0))}%` }} /></div>
    </div> },
    { key: 'annualRevenue', label: 'Revenue', className: 'tabular-nums', cellClassName: 'tabular-nums', render: (company) => company.annualRevenue == null ? '—' : Number(company.annualRevenue).toLocaleString('en-IN') },
    ...(canAssign ? [{ key: 'actions', label: 'Actions', render: (company) => <button type="button" className="secondary px-3 py-1 text-xs" onClick={() => {
      setAssignmentCompany(company);
      setAssignmentValue(isAdmin ? company.assignedManager?._id || '' : company.assignedTo?._id || '');
    }}>Assign</button> }] : [])
  ];

  useEffect(() => {
    if (!showForm && !assignmentCompany) return;
    let active = true;
    setOptionsLoading(true);
    api('/companies/assignment-options', { token: session.token })
      .then((data) => { if (active) setAssignmentOptions(data.options); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setOptionsLoading(false); });
    return () => { active = false; };
  }, [showForm, assignmentCompany, session.token]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const { assignedManager, assignedTo, ...companyFields } = form;
      const payload = {
        ...companyFields,
        employeeCount: form.employeeCount === '' ? undefined : Number(form.employeeCount),
        annualRevenue: form.annualRevenue === '' ? undefined : Number(form.annualRevenue),
        initialContact: form.initialContact,
        ...(isAdmin ? { assignedManager: assignedManager || null } : { assignedTo: assignedTo || null })
      };

      const saveAssignment = async (event) => {
        event.preventDefault();
        if (!assignmentCompany) return;
        setError('');
        setOptionsLoading(true);
        try {
          const field = isAdmin ? 'assignedManager' : 'assignedTo';
          const data = await api(`/companies/${assignmentCompany._id}`, {
            token: session.token,
            method: 'PATCH',
            body: JSON.stringify({ [field]: assignmentValue || null })
          });
          setCompanies((current) => current.map((company) => company._id === assignmentCompany._id ? data.company : company));
          setAssignmentCompany(null);
          setNotice(isAdmin ? 'Managing Sales Manager updated.' : 'Sales Representative assignment updated.');
        } catch (err) {
          setError(err.message);
        } finally {
          setOptionsLoading(false);
        }
      };
      await api('/companies', { token: session.token, method: 'POST', body: JSON.stringify(payload) });
      if (!isAdmin) setNotice('Company created and assigned to you. An Admin has been notified for review.');
      setShowForm(false);
      setForm(emptyCompany);
      setPagination((old) => ({ ...old, page: 1 }));
      setListVersion((version) => version + 1);
    } catch (err) { setError(err.message); }
  };

  return <div className="space-y-5">
    <div className="flex items-center justify-between"><div><h1 className="text-2xl font-bold text-charcoal">Companies</h1><p className="text-sm text-gray-500">{pagination.total} accounts</p></div>{canCreate && <button onClick={() => { setError(''); setNotice(''); setShowForm(true); }} className="bg-dark-cyan px-4 py-2 font-semibold text-white">+ Add Company</button>}</div>
    {notice && <div className="border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</div>}
    {(filters.companyId || filters.intentTier) && <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-cyan/30 bg-alice px-4 py-2 text-sm text-charcoal">
      <span>{filters.intentTier || 'Dashboard company'} filter applied{filters.companyId ? ' · exact company selected' : ''}</span>
      <button onClick={() => { setFilters((current) => ({ ...current, companyId: '', intentTier: '' })); setPagination((current) => ({ ...current, page: 1 })); }} className="px-2 py-1 text-dark-cyan underline">Clear dashboard filter</button>
    </div>}
    {error && <div className="border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Company account views">
      <button type="button" role="tab" aria-selected={!highIntentSelected} onClick={() => { setFilters((current) => ({ ...current, intentTier: '' })); setPagination((current) => ({ ...current, page: 1 })); }} className={!highIntentSelected ? 'primary' : 'secondary'}>All Accounts</button>
      <button type="button" role="tab" aria-selected={highIntentSelected} onClick={() => { setFilters((current) => ({ ...current, intentTier: 'High Intent' })); setPagination((current) => ({ ...current, page: 1 })); }} className={highIntentSelected ? 'primary' : 'secondary'}>High Intent Surge</button>
    </div>
    <FilterSortToolbar className="grid gap-2 md:grid-cols-[minmax(180px,2fr)_1fr_1fr_1fr_1fr]">
      <input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Search company name" aria-label="Search companies" />
      <input value={filters.industry} onChange={(event) => setFilters({ ...filters, industry: event.target.value })} placeholder="Industry" aria-label="Filter by industry" />
      <input value={filters.location} onChange={(event) => setFilters({ ...filters, location: event.target.value })} placeholder="Location" aria-label="Filter by location" />
      <select value={filters.companySize} onChange={(event) => setFilters({ ...filters, companySize: event.target.value })} aria-label="Filter by company size"><option value="">All sizes</option><option>Small</option><option>Medium</option><option>Large</option></select>
      {canFilterArchived ? <select value={filters.isArchived} onChange={(event) => setFilters({ ...filters, isArchived: event.target.value })} aria-label="Filter archive state"><option value="false">Active</option><option value="true">Archived</option></select> : <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })} aria-label="Filter by status"><option value="">All statuses</option><option>Prospect</option><option>Customer</option><option>Inactive</option></select>}
      {canFilterArchived && <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })} aria-label="Filter by status"><option value="">All statuses</option><option>Prospect</option><option>Customer</option><option>Inactive</option></select>}
      <select value={`${filters.sort}:${filters.order}`} onChange={(event) => { const [sort, order] = event.target.value.split(':'); setFilters({ ...filters, sort, order }); }} aria-label="Sort companies"><option value="createdAt:desc">Newest</option><option value="intentScore:desc">Intent high-low</option><option value="intentScore:asc">Intent low-high</option><option value="annualRevenue:desc">Revenue high-low</option><option value="annualRevenue:asc">Revenue low-high</option><option value="name:asc">Name A-Z</option></select>
    </FilterSortToolbar>
    <DataTable columns={columns} rows={companies} rowKey={(company) => company._id} emptyText="No companies found." />
    <div className="flex items-center justify-between text-sm"><span className="tabular-nums">Page {pagination.page} of {pagination.totalPages || 1}</span><div className="flex gap-2"><button disabled={pagination.page <= 1} onClick={() => setPagination((old) => ({ ...old, page: old.page - 1 }))} className="border px-3 py-1 disabled:opacity-40">Previous</button><button disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination((old) => ({ ...old, page: old.page + 1 }))} className="border px-3 py-1 disabled:opacity-40">Next</button></div></div>
    {showForm && <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl overflow-auto bg-white p-6 shadow-xl"><h2 className="mb-4 text-xl font-bold">Add Company</h2><div className="grid gap-3 md:grid-cols-2">{[['name','Name'],['website','Website'],['industry','Industry'],['location','Location'],['employeeCount','Employees'],['annualRevenue','Annual Revenue']].map(([key,label]) => <label key={key} className="text-sm">{label}<input required={['name','industry','location'].includes(key)} type={['employeeCount','annualRevenue'].includes(key) ? 'number' : 'text'} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className="mt-1 w-full border px-3 py-2" /></label>)}
      {isAdmin ? <label className="text-sm">Managing Sales Manager<select value={form.assignedManager} onChange={(event) => setForm({ ...form, assignedManager: event.target.value })} className="mt-1 w-full border px-3 py-2"><option value="">Unassigned</option>{assignmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name} ({option.assignedCount} {option.assignedCount === 1 ? 'company' : 'companies'})</option>)}</select>{optionsLoading && <span className="text-xs text-gray-500">Loading eligible managers...</span>}</label> : <label className="text-sm">Sales Representative<select value={form.assignedTo} onChange={(event) => setForm({ ...form, assignedTo: event.target.value })} className="mt-1 w-full border px-3 py-2"><option value="">Keep unassigned</option>{assignmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name} ({option.assignedCount} {option.assignedCount === 1 ? 'company' : 'companies'})</option>)}</select><span className="text-xs text-gray-500">The company will be managed by you. Admin review notification is sent after creation.</span>{optionsLoading && <span className="text-xs text-gray-500">Loading eligible representatives...</span>}</label>}
      <label className="text-sm">Size<select value={form.companySize} onChange={(event) => setForm({ ...form, companySize: event.target.value })} className="mt-1 w-full border px-3 py-2"><option value="">Not set</option><option>Small</option><option>Medium</option><option>Large</option></select></label><label className="text-sm">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-1 w-full border px-3 py-2"><option>Prospect</option><option>Customer</option><option>Inactive</option></select></label>
      <div className="md:col-span-2 rounded border border-slate-200 p-4"><h3 className="mb-3 font-semibold">Initial Contact (required)</h3><div className="grid gap-3 md:grid-cols-2">
        {['firstName','lastName','email','phone','designation'].map((key) => <label key={key} className="text-sm">{key.replace(/([A-Z])/g, ' $1')}<input required={['firstName','lastName','email'].includes(key)} type={key === 'email' ? 'email' : 'text'} value={form.initialContact[key]} onChange={(event) => setForm({ ...form, initialContact: { ...form.initialContact, [key]: event.target.value } })} className="mt-1 w-full border px-3 py-2" /></label>)}
      </div></div></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowForm(false)} className="border px-4 py-2">Cancel</button><button type="submit" disabled={optionsLoading} className="bg-dark-cyan px-4 py-2 font-semibold text-white disabled:opacity-50">Create</button></div></form></div>}
    {assignmentCompany && <Modal title={`Assign ${assignmentCompany.name}`} onClose={() => setAssignmentCompany(null)} className="max-w-lg"><form onSubmit={saveAssignment} className="space-y-4">
      <label className="block text-sm font-medium">{isAdmin ? 'Managing Sales Manager' : 'Sales Representative'}
        <select className="mt-1" value={assignmentValue} onChange={(event) => setAssignmentValue(event.target.value)} disabled={optionsLoading}>
          <option value="">Unassigned</option>
          {assignmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.assignedCount} assigned companies</option>)}
        </select>
      </label>
      <p className="text-xs text-slate-500">{isAdmin ? 'The managing Sales Manager owns the account scope; changing this manager clears the previous representative assignment.' : 'Only active representatives who report to you are available.'}</p>
      <div className="flex justify-end gap-2"><button type="button" className="secondary" onClick={() => setAssignmentCompany(null)}>Cancel</button><button type="submit" className="primary" disabled={optionsLoading}>{optionsLoading ? 'Loading…' : 'Save assignment'}</button></div>
    </form></Modal>}
  </div>;
}
