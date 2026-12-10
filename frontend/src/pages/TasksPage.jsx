import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

const STATUSES = ['Pending', 'In Progress', 'Completed', 'Overdue'];
const EDITABLE_STATUSES = ['Pending', 'In Progress', 'Completed'];
const emptyForm = (user) => ({
  title: '',
  description: '',
  assignedTo: user.id,
  companyId: '',
  leadId: '',
  dueDate: localDateTime(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  status: 'Pending'
});

function localDateTime(value) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toId(value) {
  return value?._id || value || '';
}

export default function TasksPage() {
  const { session, user } = useAuth();
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [leads, setLeads] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ status: 'All', assignedTo: '', companyId: '', leadId: '', search: '', order: 'asc' });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const canAssign = ['Admin', 'Sales Manager'].includes(user.role);
  const canEditDetails = ['Admin', 'Sales Manager', 'Marketing Manager'].includes(user.role);
  const canDelete = user.role === 'Admin';

  const loadTasks = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: '20', order: filters.order });
    for (const [key, value] of Object.entries(filters)) {
      if (value && key !== 'order') params.set(key, value);
    }
    const data = await api(`/tasks?${params}`, { token: session.token });
    setTasks(data.tasks);
    setPagination(data.pagination);
  }, [filters, page, session.token]);

  useEffect(() => {
    loadTasks().catch((err) => setError(err.message));
  }, [loadTasks]);

  useEffect(() => {
    const loadReferences = async () => {
      const [companyData, leadData] = await Promise.all([
        api('/companies?limit=100', { token: session.token }),
        api('/leads?limit=100', { token: session.token })
      ]);
      setCompanies(companyData.companies);
      setLeads(leadData.leads);
      if (canAssign) {
        const userData = await api('/users', { token: session.token });
        setUsers(userData.users.filter((item) => item.isActive));
      }
    };
    loadReferences().catch((err) => setError(err.message));
  }, [canAssign, session.token]);

  const assigneeOptions = useMemo(() => users.filter((item) =>
    item.id === user.id || (user.role === 'Admin' || (user.role === 'Sales Manager' &&
      item.role === 'Sales Representative' && item.managerId === user.id))
  ), [users, user.id, user.role]);

  const openCreate = () => {
    setError('');
    setEditingId(null);
    setForm(emptyForm(user));
  };

  const openEdit = (task) => {
    setError('');
    setEditingId(task._id);
    setForm({
      title: task.title,
      description: task.description || '',
      assignedTo: toId(task.assignedTo),
      companyId: toId(task.companyId),
      leadId: toId(task.leadId),
      dueDate: localDateTime(task.dueDate),
      status: task.status === 'Overdue' ? task.statusBeforeOverdue || 'Pending' : task.status
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    const payload = {
      ...form,
      assignedTo: canAssign ? form.assignedTo : user.id,
      companyId: form.companyId || null,
      leadId: form.leadId || null,
      dueDate: new Date(form.dueDate).toISOString()
    };
    try {
      await api(editingId ? `/tasks/${editingId}` : '/tasks', {
        token: session.token,
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      });
      setForm(null);
      await loadTasks();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (task, status) => {
    setError('');
    try {
      await api(`/tasks/${task._id}`, {
        token: session.token,
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const removeTask = async (task) => {
    setError('');
    try {
      await api(`/tasks/${task._id}`, { token: session.token, method: 'DELETE' });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleLeads = form?.companyId
    ? leads.filter((lead) => toId(lead.companyId) === form.companyId)
    : leads;
  const focusedId = searchParams.get('focus');

  useEffect(() => {
    if (!focusedId || tasks.some((task) => task._id === focusedId)) return;
    api(`/tasks/${focusedId}`, { token: session.token })
      .then(({ task }) => setTasks((current) => current.some((item) => item._id === task._id) ? current : [task, ...current]))
      .catch((err) => setError(err.message));
  }, [focusedId, session.token, tasks]);

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">Tasks</h1>
        <p className="text-sm text-slate-600"><span className="tabular-nums">{pagination.total}</span> tasks in your scope</p>
      </div>
      <button className="primary" onClick={openCreate}>+ Create task</button>
    </div>
    {error && <div role="alert" className="message error">{error}</div>}

    <div className="sticky top-[73px] z-10 grid gap-2 rounded border-b border-slate-200 bg-white p-3 md:grid-cols-3 xl:grid-cols-6">
      <select aria-label="Filter by status" value={filters.status} onChange={(event) => { setFilters({ ...filters, status: event.target.value }); setPage(1); }}>
        <option>All</option>{STATUSES.map((status) => <option key={status}>{status}</option>)}
      </select>
      {canAssign && <select aria-label="Filter by assignee" value={filters.assignedTo} onChange={(event) => { setFilters({ ...filters, assignedTo: event.target.value }); setPage(1); }}>
        <option value="">All assignees</option>{assigneeOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>}
      <select aria-label="Filter by company" value={filters.companyId} onChange={(event) => { setFilters({ ...filters, companyId: event.target.value }); setPage(1); }}>
        <option value="">All companies</option>{companies.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
      </select>
      <select aria-label="Filter by lead" value={filters.leadId} onChange={(event) => { setFilters({ ...filters, leadId: event.target.value }); setPage(1); }}>
        <option value="">All leads</option>{leads.map((item) => <option key={item._id} value={item._id}>{item.title}</option>)}
      </select>
      <input aria-label="Search tasks" value={filters.search} onChange={(event) => { setFilters({ ...filters, search: event.target.value }); setPage(1); }} placeholder="Search title or description" />
      <select aria-label="Sort due date" value={filters.order} onChange={(event) => { setFilters({ ...filters, order: event.target.value }); setPage(1); }}>
        <option value="asc">Due soonest</option><option value="desc">Due latest</option>
      </select>
    </div>

    <div className="max-h-[calc(100vh-250px)] overflow-auto rounded border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-alice text-charcoal"><tr><th className="p-3">Task</th><th>Status</th><th>Assignee</th><th>Company / Lead</th><th className="tabular-nums">Due</th><th>Actions</th></tr></thead>
        <tbody>{tasks.map((task) => <tr key={task._id} id={task._id} className={`border-t hover:bg-alice/40 ${focusedId === task._id ? 'bg-cyan/10' : ''}`}>
          <td className="p-3"><div className="font-semibold">{task.title}</div>{task.description && <div className="mt-1 max-w-xs truncate text-xs text-slate-500">{task.description}</div>}</td>
          <td><span className={`rounded-full px-2 py-1 text-xs font-semibold ${task.status === 'Overdue' ? 'bg-red-100 text-red-700' : task.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-alice text-charcoal'}`}>{task.status}</span></td>
          <td>{task.assignedTo?.name || '—'}</td>
          <td>{task.companyId?.name || '—'}{task.leadId?.title && <div className="text-xs text-slate-500">{task.leadId.title}</div>}</td>
          <td className="tabular-nums">{new Date(task.dueDate).toLocaleString()}</td>
          <td className="space-x-1 whitespace-nowrap p-2">
            {canEditDetails && <button className="secondary px-2 py-1 text-xs" onClick={() => openEdit(task)}>Edit</button>}
            {['Pending', 'Overdue'].includes(task.status) && <button className="secondary px-2 py-1 text-xs" onClick={() => updateStatus(task, 'In Progress')}>Start</button>}
            {task.status !== 'Completed' && <button className="primary px-2 py-1 text-xs" onClick={() => updateStatus(task, 'Completed')}>Mark completed</button>}
            {canDelete && <button className="danger px-2 py-1 text-xs" onClick={() => removeTask(task)}>Delete</button>}
          </td>
        </tr>)}</tbody>
      </table>
      {!tasks.length && <div className="p-8 text-center text-slate-500">No tasks match these filters.</div>}
    </div>
    <div className="flex items-center justify-between text-sm text-slate-600">
      <span>Page <span className="tabular-nums">{pagination.page || 1}</span> of <span className="tabular-nums">{pagination.totalPages || 1}</span></span>
      <div className="flex gap-2">
        <button className="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <button className="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div>
    </div>

    {form && <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-auto rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold text-charcoal">{editingId ? 'Edit task' : 'Create task'}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm md:col-span-2">Title<input required maxLength={180} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label className="text-sm md:col-span-2">Description<textarea rows="3" maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" /></label>
          {canAssign ? <label className="text-sm">Assign to<select required value={form.assignedTo} onChange={(event) => setForm({ ...form, assignedTo: event.target.value })}>
            {assigneeOptions.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.role}</option>)}
          </select></label> : <p className="self-center text-sm">Assigned to: <strong>{user.name}</strong></p>}
          <label className="text-sm">Due date<input required type="datetime-local" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label>
          <label className="text-sm">Company<select value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value, leadId: visibleLeads.some((lead) => toId(lead.companyId) === event.target.value && lead._id === form.leadId) ? form.leadId : '' })}>
            <option value="">No company</option>{companies.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </select></label>
          <label className="text-sm">Lead<select value={form.leadId} onChange={(event) => setForm({ ...form, leadId: event.target.value })}>
            <option value="">No lead</option>{visibleLeads.map((item) => <option key={item._id} value={item._id}>{item.title}</option>)}
          </select></label>
          {editingId && <label className="text-sm">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
            {EDITABLE_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select></label>}
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="secondary" onClick={() => setForm(null)}>Cancel</button><button type="submit" className="primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create task'}</button></div>
      </form>
    </div>}
  </div>;
}
