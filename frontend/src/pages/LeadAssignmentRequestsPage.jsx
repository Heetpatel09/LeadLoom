import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export default function LeadAssignmentRequestsPage() {
  const { session } = useAuth();
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');

  const load = async () => {
    const data = await api('/lead-assignment-requests?status=Pending', { token: session.token });
    setRequests(data.requests);
  };

  useEffect(() => { load().catch((err) => setError(err.message)); }, [session.token]);

  const decide = async (request, action) => {
    setError('');
    try {
      await api(`/lead-assignment-requests/${request._id}/${action}`, { token: session.token, method: 'POST' });
      await load();
    } catch (err) { setError(err.message); }
  };

  return <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Website Lead Assignment Requests</h1><p className="text-sm text-slate-500">Accept a lead for your managed company or pass it to the next available Sales Manager.</p></div>
    {error && <div className="message error">{error}</div>}
    <div className="space-y-3">{requests.map((item) => <article key={item._id} className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 md:flex-row md:items-center"><div><h2 className="font-bold">{item.leadId?.title || 'Website enquiry'}</h2><p className="text-sm text-slate-600">{item.companyId?.name || 'Company unavailable'}</p><time dateTime={item.createdAt} className="mt-1 block text-xs text-slate-400">Received {new Date(item.createdAt).toLocaleString()}</time></div><div className="flex gap-2"><button className="primary" onClick={() => decide(item, 'accept')}>Accept</button><button className="secondary" onClick={() => decide(item, 'reject')}>Reject and route next</button></div></article>)}
      {!requests.length && <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">No pending assignment requests.</div>}
    </div>
  </div>;
}
