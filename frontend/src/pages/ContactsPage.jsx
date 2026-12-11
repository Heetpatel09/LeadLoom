import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import DataTable from '../components/ui/DataTable.jsx';
import FilterSortToolbar from '../components/ui/FilterSortToolbar.jsx';
import Modal from '../components/ui/Modal.jsx';

const emptyContact = { firstName: '', lastName: '', email: '', phone: '', designation: '', companyId: '' };

export default function ContactsPage() {
  const { session, user } = useAuth();
  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [form, setForm] = useState(emptyContact);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const canMutate = ['Admin', 'Sales Manager', 'Sales Representative'].includes(user.role);

  const load = async () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (companyId) params.set('companyId', companyId);
    params.set('page', String(page));
    params.set('limit', '20');
    const data = await api(`/contacts?${params}`, { token: session.token });
    setContacts(data.contacts);
    setPagination(data.pagination);
  };

  useEffect(() => {
    const timer = setTimeout(() => load().catch((err) => setError(err.message)), 250);
    return () => clearTimeout(timer);
  }, [search, companyId, page, session.token]);

  useEffect(() => {
    api('/companies?limit=100', { token: session.token })
      .then((data) => setCompanies(data.companies))
      .catch((err) => setError(err.message));
  }, [session.token]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyContact);
    setShowForm(true);
  };

  const openEdit = (contact) => {
    setEditingId(contact._id);
    setForm({
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      phone: contact.phone || '',
      designation: contact.designation || '',
      companyId: contact.companyId?._id || contact.companyId
    });
    setShowForm(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      if (editingId) await api(`/contacts/${editingId}`, { token: session.token, method: 'PATCH', body: JSON.stringify(form) });
      else await api('/contacts', { token: session.token, method: 'POST', body: JSON.stringify(form) });
      setShowForm(false);
      await load();
    } catch (err) { setError(err.message); }
  };

  const remove = async (id) => {
    setError('');
    try { await api(`/contacts/${id}`, { token: session.token, method: 'DELETE' }); await load(); }
    catch (err) { setError(err.message); }
  };

  const columns = [
    { key: 'name', label: 'Name', render: (contact) => <span className="font-semibold">{contact.firstName} {contact.lastName}</span> },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone', cellClassName: 'tabular-nums', render: (contact) => contact.phone || '—' },
    { key: 'designation', label: 'Designation', render: (contact) => contact.designation || '—' },
    { key: 'company', label: 'Company', render: (contact) => contact.companyId?.name || '—' },
    ...(canMutate ? [{ key: 'actions', label: 'Actions', render: (contact) => <div className="flex gap-2"><button className="secondary px-2 py-1 text-xs" onClick={() => openEdit(contact)}>Edit</button><button className="danger px-2 py-1 text-xs" onClick={() => remove(contact._id)}>Delete</button></div> }] : [])
  ];

  return <div className="space-y-4">
    <div className="flex items-center justify-between"><div><h1 className="text-2xl font-bold">Contacts</h1><p className="text-sm text-gray-500"><span className="tabular-nums">{pagination.total}</span> contacts in your scope</p></div>{canMutate && <button className="primary" onClick={openCreate}>+ Add Contact</button>}</div>
    {error && <div className="message error">{error}</div>}
    <FilterSortToolbar className="grid gap-2 md:grid-cols-2">
      <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or email" aria-label="Search contacts" />
      <select value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1); }} aria-label="Filter by company"><option value="">All companies</option>{companies.map((company) => <option key={company._id} value={company._id}>{company.name}</option>)}</select>
    </FilterSortToolbar>
    <DataTable columns={columns} rows={contacts} rowKey={(contact) => contact._id} emptyText="No contacts found." />
    <div className="flex items-center justify-between text-sm text-slate-600"><span>Page <span className="tabular-nums">{pagination.page || 1}</span> of <span className="tabular-nums">{pagination.totalPages || 1}</span></span><div className="flex gap-2"><button className="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
    {showForm && <Modal title={editingId ? 'Edit Contact' : 'Add Contact'} onClose={() => setShowForm(false)} className="max-w-xl"><form onSubmit={submit}><div className="grid gap-3 md:grid-cols-2">
      {['firstName','lastName','email','phone','designation'].map((key) => <label key={key} className="text-sm capitalize">{key.replace(/([A-Z])/g,' $1')}<input required={['firstName','lastName','email'].includes(key)} type={key === 'email' ? 'email' : 'text'} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
      <label className="text-sm">Company<select required value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value })}><option value="">Select company</option>{companies.map((company) => <option key={company._id} value={company._id}>{company.name}</option>)}</select></label>
    </div><div className="mt-5 flex justify-end gap-2"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="primary">{editingId ? 'Save' : 'Create'}</button></div></form></Modal>}
  </div>;
}
