import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import FilterSortToolbar from '../components/ui/FilterSortToolbar.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

const stages = ['New','Contacted','Qualified','Proposal','Negotiation','Converted','Lost'];
const emptyLead = { title: '', companyId: '', contactId: '', assignedTo: '', stage: 'New', estimatedValue: 0, followUpDate: '' };
const emptyNewCompany = { name:'', website:'', industry:'', location:'', employeeCount:'', annualRevenue:'', companySize:'', status:'Prospect', assignedManager:'', assignedTo:'', initialContact:{ firstName:'', lastName:'', email:'', phone:'', designation:'' } };

export default function LeadsPage() {
  const { session, user } = useAuth();
  const [searchParams] = useSearchParams();
  const focusedLeadId = searchParams.get('focus');
  const [tab, setTab] = useState('active');
  const [leads, setLeads] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [filters, setFilters] = useState({ stage:'', companyId:'', assignedTo:'' });
  const [showForm, setShowForm] = useState(false);
  const [inlineCompany, setInlineCompany] = useState(false);
  const [form, setForm] = useState(emptyLead);
  const [newCompany, setNewCompany] = useState(emptyNewCompany);
  const [assignmentOptions, setAssignmentOptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const canCreate = ['Admin','Sales Manager','Sales Representative'].includes(user.role);
  const canApprove = ['Admin','Sales Manager'].includes(user.role);

  const load = async () => {
    const params = new URLSearchParams();
    if (tab === 'pending') params.set('view','pending');
    if (filters.stage) params.set('stage',filters.stage);
    if (filters.companyId) params.set('companyId',filters.companyId);
    if (filters.assignedTo) params.set('assignedTo',filters.assignedTo);
    const data = await api(`/leads?${params}`, { token: session.token });
    setLeads(data.leads);
  };

  useEffect(() => { load().catch((err) => setError(err.message)); }, [tab, filters, session.token]);
  useEffect(() => {
    if (!focusedLeadId) return;
    api(`/leads/${focusedLeadId}`, { token: session.token })
      .then((data) => setSelected(data.lead))
      .catch((err) => setError(err.message));
  }, [focusedLeadId, session.token]);
  useEffect(() => {
    api('/companies?limit=100',{token:session.token}).then((data)=>setCompanies(data.companies)).catch((err)=>setError(err.message));
  },[session.token]);
  useEffect(() => {
    if (!form.companyId) { setContacts([]); return; }
    api(`/contacts?companyId=${form.companyId}&limit=100`,{token:session.token}).then((data)=>setContacts(data.contacts)).catch((err)=>setError(err.message));
  },[form.companyId,session.token]);
  useEffect(() => {
    if (!showForm || !['Admin','Sales Manager'].includes(user.role)) return;
    api('/companies/assignment-options',{token:session.token}).then((data)=>setAssignmentOptions(data.options)).catch((err)=>setError(err.message));
  },[showForm,user.role,session.token]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const payload = {...form, estimatedValue:Number(form.estimatedValue)};
      if (inlineCompany) payload.newCompany = {
        ...newCompany,
        employeeCount:newCompany.employeeCount === '' ? undefined : Number(newCompany.employeeCount),
        annualRevenue:newCompany.annualRevenue === '' ? undefined : Number(newCompany.annualRevenue)
      };
      await api('/leads',{token:session.token,method:'POST',body:JSON.stringify(payload)});
      setShowForm(false); setForm(emptyLead); setNewCompany(emptyNewCompany); setInlineCompany(false); await load();
    } catch (err) { setError(err.message); }
  };

  const updateLead = async (id, payload) => {
    setError('');
    try { const data=await api(`/leads/${id}`,{token:session.token,method:'PATCH',body:JSON.stringify(payload)}); setSelected(data.lead); await load(); }
    catch (err) { setError(err.message); }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    try { const data=await api(`/leads/${selected._id}/notes`,{token:session.token,method:'POST',body:JSON.stringify({text:note})}); setSelected(data.lead); setNote(''); await load(); }
    catch (err) { setError(err.message); }
  };
  const decide = async (lead, action) => {
    try { await api(`/leads/${lead._id}/${action}`,{token:session.token,method:'POST'}); await load(); }
    catch (err) { setError(err.message); }
  };

  return <div className="space-y-4">
    <div className="flex items-center justify-between"><div><h1 className="text-2xl font-bold">Leads</h1><p className="text-sm text-gray-500">{tab === 'pending' ? 'Approval queue' : 'Active pipeline'}</p></div>{canCreate && <button className="primary" onClick={()=>{setError('');setShowForm(true)}}>+ Create Lead</button>}</div>
    {error && <div className="message error">{error}</div>}
    <div className="flex gap-2"><button className={tab==='active'?'primary':'secondary'} onClick={()=>setTab('active')}>Active Pipeline</button>{user.role !== 'Marketing Manager' && <button className={tab==='pending'?'primary':'secondary'} onClick={()=>setTab('pending')}>Pending Rep Leads</button>}</div>
    {tab==='active' && <FilterSortToolbar className="grid gap-2 md:grid-cols-3">
      <select value={filters.stage} onChange={(event)=>setFilters({...filters,stage:event.target.value})}><option value="">All stages</option>{stages.map((stage)=><option key={stage}>{stage}</option>)}</select>
      <select value={filters.companyId} onChange={(event)=>setFilters({...filters,companyId:event.target.value})}><option value="">All companies</option>{companies.map((company)=><option key={company._id} value={company._id}>{company.name}</option>)}</select>
      <input value={filters.assignedTo} onChange={(event)=>setFilters({...filters,assignedTo:event.target.value})} placeholder="Assigned representative ID" />
    </FilterSortToolbar>}
    <div className="max-h-[calc(100vh-280px)] overflow-auto rounded-xl border border-slate-200/70 bg-white"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-alice text-charcoal"><tr><th className="p-3">Lead</th><th>Company</th><th>Stage</th><th>Assigned</th><th className="tabular-nums">Value</th><th>Follow-up</th>{tab==='pending'&&canApprove&&<th>Actions</th>}</tr></thead><tbody>{leads.map((lead)=><tr key={lead._id} className="border-t border-slate-100 hover:bg-[#DBEEFA]/25"><td className="p-3 font-semibold"><button className="text-cyan" onClick={()=>setSelected(lead)}>{lead.title}</button></td><td>{lead.companyId?.name||'-'}</td><td><StatusBadge>{lead.stage}</StatusBadge></td><td>{lead.assignedTo?.name||'-'}</td><td className="tabular-nums">{Number(lead.estimatedValue || 0).toLocaleString('en-IN')}</td><td className="tabular-nums">{lead.followUpDate?new Date(lead.followUpDate).toLocaleDateString():'-'}</td>{tab==='pending'&&canApprove&&<td className="space-x-2"><button className="primary px-2 py-1" onClick={()=>decide(lead,'approve')}>Approve</button><button className="danger px-2 py-1" onClick={()=>decide(lead,'reject')}>Reject</button></td>}</tr>)}</tbody></table>{!leads.length&&<div className="p-8 text-center text-gray-500">No leads found.</div>}</div>

    {showForm&&<div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-lg bg-white p-6 shadow-xl"><h2 className="mb-4 text-xl font-bold">Create Lead</h2><div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm">Title<input required value={form.title} onChange={(event)=>setForm({...form,title:event.target.value})}/></label>
      {!inlineCompany?<label className="text-sm">Company<select required value={form.companyId} onChange={(event)=>setForm({...form,companyId:event.target.value,contactId:''})}><option value="">Select company</option>{companies.map((company)=><option key={company._id} value={company._id}>{company.name}</option>)}</select></label>:<div/>}
      {!inlineCompany&&<label className="text-sm">Contact<select value={form.contactId} onChange={(event)=>setForm({...form,contactId:event.target.value})}><option value="">No contact</option>{contacts.map((contact)=><option key={contact._id} value={contact._id}>{contact.firstName} {contact.lastName}</option>)}</select></label>}
      {['Admin','Sales Manager'].includes(user.role)&&<label className="text-sm md:col-span-2"><input type="checkbox" className="mr-2 w-auto" checked={inlineCompany} onChange={(event)=>setInlineCompany(event.target.checked)}/>Create a new company inline</label>}
      {inlineCompany&&<div className="md:col-span-2 rounded border border-slate-200 p-4"><h3 className="text-sm font-bold">New Company + Initial Contact</h3><div className="mt-3 grid gap-3 md:grid-cols-2">
        {['name','website','industry','location','employeeCount','annualRevenue'].map((key)=><label key={key} className="text-sm capitalize">{key.replace(/([A-Z])/g,' $1')}<input required={['name','industry','location'].includes(key)} type={['employeeCount','annualRevenue'].includes(key)?'number':'text'} value={newCompany[key]} onChange={(event)=>setNewCompany({...newCompany,[key]:event.target.value})}/></label>)}
        {['firstName','lastName','email','phone','designation'].map((key)=><label key={key} className="text-sm">Initial contact {key}<input required={['firstName','lastName','email'].includes(key)} type={key==='email'?'email':'text'} value={newCompany.initialContact[key]} onChange={(event)=>setNewCompany({...newCompany,initialContact:{...newCompany.initialContact,[key]:event.target.value}})}/></label>)}
      </div></div>}
      {['Admin','Sales Manager'].includes(user.role)&&<label className="text-sm">Assigned Representative<select value={form.assignedTo} onChange={(event)=>setForm({...form,assignedTo:event.target.value})}><option value="">Unassigned</option>{assignmentOptions.map((option)=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
      <label className="text-sm">Estimated Value<input className="tabular-nums" type="number" min="0" value={form.estimatedValue} onChange={(event)=>setForm({...form,estimatedValue:event.target.value})}/></label>
      <label className="text-sm">Follow-up Date<input type="date" value={form.followUpDate} onChange={(event)=>setForm({...form,followUpDate:event.target.value})}/></label>
      <label className="text-sm">Stage<select value={form.stage} onChange={(event)=>setForm({...form,stage:event.target.value})}>{stages.map((stage)=><option key={stage}>{stage}</option>)}</select></label>
    </div><div className="mt-5 flex justify-end gap-2"><button type="button" className="secondary" onClick={()=>setShowForm(false)}>Cancel</button><button type="submit" className="primary">Create</button></div></form></div>}

    {selected&&<div className="fixed inset-0 z-40 flex justify-end bg-black/30"><aside className="h-full w-full max-w-md overflow-auto bg-white p-6 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-xl font-bold">{selected.title}</h2><button className="secondary" onClick={()=>setSelected(null)}>Close</button></div><div className="mt-4 space-y-3">
      {selected.approvalStatus==='Approved'&&user.role!== 'Marketing Manager'&&<><label className="text-sm">Stage<select value={selected.stage} onChange={(event)=>updateLead(selected._id,{stage:event.target.value})}>{stages.map((stage)=><option key={stage}>{stage}</option>)}</select></label><label className="text-sm">Estimated Value<input className="tabular-nums" type="number" min="0" value={selected.estimatedValue||0} onChange={(event)=>updateLead(selected._id,{estimatedValue:Number(event.target.value)})}/></label><label className="text-sm">Follow-up Date<input type="date" value={selected.followUpDate?selected.followUpDate.slice(0,10):''} onChange={(event)=>updateLead(selected._id,{followUpDate:event.target.value||null})}/></label><div><h3 className="font-semibold">Notes</h3>{selected.notes?.map((item,index)=><div key={index} className="mt-2 border-l-2 border-cyan pl-3 text-sm">{item.text}</div>)}</div><div className="flex gap-2"><input value={note} onChange={(event)=>setNote(event.target.value)} placeholder="Add note"/><button className="primary" onClick={addNote}>Add</button></div></>}
      {selected.approvalStatus==='Pending'&&<p className="message bg-alice">This lead is pending manager approval.</p>}
    </div></aside></div>}
  </div>;
}
