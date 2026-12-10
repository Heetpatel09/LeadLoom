import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

const emptyContact = { firstName: '', lastName: '', email: '', phone: '', designation: '', companyId: '' };

export default function ContactsPage() {
  const { session, user } = useAuth();
  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [form, setForm] = useState(emptyContact);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const canMutate = ['Admin', 'Sales Manager', 'Sales Representative'].includes(user.role);

  const load = async () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (companyId) params.set('companyId', companyId);
    const data = await api(`/contacts?${params}`, { token: session.token });
    setContacts(data.contacts);
  };

  useEffect(() => {
    const timer = setTimeout(() => load().catch((err) => setError(err.message)), 250);
    return () => clearTimeout(timer);
  }, [search, companyId, session.token]);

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

  return <div className="space-y-4">
    <div className="flex items-center justify-between"><div><h1 className="text-2xl font-bold">Contacts</h1><p className="text-sm text-gray-500">{contacts.length} displayed</p></div>{canMutate && <button className="primary" onClick={openCreate}>+ Add Contact</button>}</div>
    {error && <div className="message error">{error}</div>}
    <div className="sticky top-[73px] z-10 grid gap-2 border-b border-slate-200 bg-white py-3 md:grid-cols-2">
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" />
      <select value={companyId} onChange={(event) => setCompanyId(event.target.value)}><option value="">All companies</option>{companies.map((company) => <option key={company._id} value={company._id}>{company.name}</option>)}</select>
    </div>
    <div className="max-h-[calc(100vh-230px)] overflow-auto border border-slate-200">
      <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-alice text-charcoal"><tr><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Designation</th><th>Company</th>{canMutate && <th>Actions</th>}</tr></thead>
        <tbody>{contacts.map((contact) => <tr key={contact._id} className="border-t hover:bg-alice/40"><td className="p-3 font-semibold">{contact.firstName} {contact.lastName}</td><td>{contact.email}</td><td className="tabular-nums">{contact.phone || '-'}</td><td>{contact.designation || '-'}</td><td>{contact.companyId?.name || '-'}</td>{canMutate && <td className="space-x-2"><button className="secondary px-2 py-1" onClick={() => openEdit(contact)}>Edit</button><button className="danger px-2 py-1" onClick={() => remove(contact._id)}>Delete</button></td>}</tr>)}</tbody>
      </table>
      {!contacts.length && <div className="p-8 text-center text-gray-500">No contacts found.</div>}
    </div>
    {showForm && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-lg bg-white p-6 shadow-xl"><h2 className="mb-4 text-xl font-bold">{editingId ? 'Edit Contact' : 'Add Contact'}</h2><div className="grid gap-3 md:grid-cols-2">
      {['firstName','lastName','email','phone','designation'].map((key) => <label key={key} className="text-sm capitalize">{key.replace(/([A-Z])/g,' $1')}<input required={['firstName','lastName','email'].includes(key)} type={key === 'email' ? 'email' : 'text'} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
      <label className="text-sm">Company<select required value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value })}><option value="">Select company</option>{companies.map((company) => <option key={company._id} value={company._id}>{company.name}</option>)}</select></label>
    </div><div className="mt-5 flex justify-end gap-2"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="primary">{editingId ? 'Save' : 'Create'}</button></div></form></div>}
  </div>;
}
