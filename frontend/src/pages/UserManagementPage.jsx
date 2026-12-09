import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

const adminRoles = ['Sales Representative', 'Sales Manager', 'Marketing Manager', 'Admin'];

export default function UserManagementPage() {
  const { user: actor, session } = useAuth();
  const [users, setUsers] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'Sales Representative' });
  const roles = actor.role === 'Admin' ? adminRoles : ['Sales Representative'];

  const reload = async () => {
    try {
      setUsers((await api('/users', { token: session.token })).users);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    reload();
  }, []);

  const create = async (event) => {
    event.preventDefault();
    setNotice('');
    setError('');
    try {
      await api('/users', { method: 'POST', token: session.token, body: JSON.stringify(form) });
      setForm({ name: '', email: '', password: '', role: 'Sales Representative' });
      setNotice('User provisioned.');
      await reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggle = async (target) => {
    setNotice('');
    setError('');
    try {
      await api(`/users/${target.id}`, { method: 'PATCH', token: session.token, body: JSON.stringify({ isActive: !target.isActive }) });
      setNotice(`User ${target.isActive ? 'deactivated' : 'activated'}.`);
      await reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (target) => {
    if (!window.confirm(`Delete ${target.name}? Linked records must already be reassigned or cleared.`)) return;
    setNotice('');
    setError('');
    try {
      await api(`/users/${target.id}`, { method: 'DELETE', token: session.token });
      setNotice('User deleted.');
      await reload();
    } catch (err) {
      setError(err.message);
    }
  };

  return <div className="space-y-6">
    <section className="card">
      <h1 className="mb-5 text-2xl font-bold">User management</h1>
      <form onSubmit={create} className="grid gap-3 md:grid-cols-4">
        <input required placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        <input required type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input required type="password" minLength="8" placeholder="Password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        {actor.role === 'Admin'
          ? <select aria-label="Account role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            {roles.map((role) => <option key={role}>{role}</option>)}
          </select>
          : <p className="flex items-center text-sm">Provisioning role: <strong className="ml-1">Sales Representative</strong></p>}
        <button className="primary md:col-span-4">Provision user</button>
      </form>
      {notice && <p className="message success" role="status">{notice}</p>}
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
    <section className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b"><th className="p-2">Name</th><th className="p-2">Role</th><th className="p-2">Status</th><th className="p-2">Actions</th></tr></thead>
        <tbody>{users.map((target) => <tr key={target.id} className="border-b">
          <td className="p-2"><div>{target.name}</div><div className="text-slate-500">{target.email}</div></td>
          <td className="p-2">{target.role}</td>
          <td className="p-2">{target.isActive ? 'Active' : 'Inactive'}</td>
          <td className="space-x-2 p-2">
            <button disabled={target.id === actor.id} onClick={() => toggle(target)} className="secondary text-xs">{target.isActive ? 'Deactivate' : 'Activate'}</button>
            <button disabled={target.id === actor.id && target.role !== 'Admin'} onClick={() => remove(target)} className="danger text-xs">Delete</button>
          </td>
        </tr>)}</tbody>
      </table>
    </section>
  </div>;
}
