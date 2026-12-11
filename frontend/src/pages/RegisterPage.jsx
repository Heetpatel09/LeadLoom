import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { AuthShell, Field } from './LoginPage.jsx';

const roles = ['Sales Manager', 'Marketing Manager', 'Sales Representative'];

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!roles.includes(form.role)) {
      setError('Select one of the available account roles.');
      return;
    }

    setBusy(true);
    try {
      const data = await api('/auth/register', { method: 'POST', body: JSON.stringify(form) });
      setNotice(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return <AuthShell title="Request access">
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name" value={form.name} onChange={(name) => setForm({ ...form, name })} />
      <Field label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} />
      <Field label="Password (8+ characters)" type="password" value={form.password} onChange={(password) => setForm({ ...form, password })} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Account role</legend>
        <p className="text-sm text-slate-600">Choose your requested role. Registration creates an inactive account; you will not receive a sign-in token until an administrator activates it.</p>
        {roles.map((role) => <label key={role} className="flex items-center gap-2 text-sm">
          <input
            required
            type="radio"
            name="role"
            value={role}
            checked={form.role === role}
            onChange={(event) => setForm({ ...form, role: event.target.value })}
            className="h-4 w-4 accent-cyan"
          />
          {role}
        </label>)}
      </fieldset>
      {notice && <p className="message success" role="status">{notice}</p>}
      {error && <p className="message error" role="alert">{error}</p>}
      <button disabled={busy} className="primary w-full">{busy ? 'Submitting…' : 'Submit registration'}</button>
    </form>
    <p className="mt-4 text-sm"><Link className="text-cyan underline" to="/login">Back to sign in</Link></p>
  </AuthShell>;
}
