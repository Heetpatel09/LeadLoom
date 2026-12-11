import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

const visitorStorageKey = 'leadloom.demo.visitorId';
const sessionStorageKey = 'leadloom.demo.sessionId';
const closedSessionStorageKey = 'leadloom.demo.sessionClosed';
const companyStorageKey = 'leadloom.demo.companyId';
const pages = ['Home', 'Product', 'Pricing', 'About', 'Contact'];
const initialForm = {
  company: { name: '', website: '', industry: 'Jewellery', location: '' },
  contact: { firstName: '', lastName: '', email: '', phone: '', designation: '' },
  subject: '',
  message: ''
};

const createId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const storedId = (storage, key) => {
  const saved = storage.getItem(key);
  if (saved) return saved;
  const id = createId();
  storage.setItem(key, id);
  return id;
};
const storedSessionId = () => {
  if (window.sessionStorage.getItem(closedSessionStorageKey) === 'true') {
    window.sessionStorage.removeItem(closedSessionStorageKey);
    const id = createId();
    window.sessionStorage.setItem(sessionStorageKey, id);
    return id;
  }
  return storedId(window.sessionStorage, sessionStorageKey);
};

export default function DemoErpPage() {
  const { user } = useAuth();
  const [page, setPage] = useState('Home');
  const [visitorId, setVisitorId] = useState(() => storedId(window.localStorage, visitorStorageKey));
  const [sessionId, setSessionId] = useState(storedSessionId);
  const [companyId, setCompanyId] = useState(() => window.localStorage.getItem(companyStorageKey) || '');
  const [websiteOpen, setWebsiteOpen] = useState(true);
  const [signals, setSignals] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const finalizedSessions = useRef(new Set());
  const pendingActivityRequests = useRef(new Set());

  const finalizeSession = async (targetSessionId, keepalive = false) => {
    if (finalizedSessions.current.has(targetSessionId)) return true;
    finalizedSessions.current.add(targetSessionId);
    try {
      await Promise.allSettled([...pendingActivityRequests.current]);
      await api('/activities/session-close', {
        method: 'POST',
        keepalive,
        body: JSON.stringify({ visitorId, sessionId: targetSessionId, ...(companyId ? { companyId } : {}) })
      });
      return true;
    } catch (closeError) {
      finalizedSessions.current.delete(targetSessionId);
      if (!keepalive) setError(`Session score could not be finalized: ${closeError.message}`);
      return false;
    }
  };

  const track = async (eventType, visitedPage, metadata) => {
    const trackingRequest = api('/activities', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ visitorId, sessionId, eventType, visitedPage, companyId: companyId || undefined, metadata })
    });
    pendingActivityRequests.current.add(trackingRequest);
    try {
      const result = await trackingRequest;
      const recorded = [result.activity, result.repeatedVisit].filter(Boolean);
      if (recorded.length) setSignals((current) => [...new Map([...recorded, ...current].map((item) => [item._id, item])).values()].slice(0, 10));
    } catch (trackingError) {
      setError(`Activity could not be recorded: ${trackingError.message}`);
    } finally {
      pendingActivityRequests.current.delete(trackingRequest);
    }
  };

  useEffect(() => {
    const eventTypes = {
      Home: 'Homepage Visit',
      Product: 'Product Page Visit',
      Pricing: 'Pricing Page Visit'
    };
    const eventType = eventTypes[page];
    if (!websiteOpen || !eventType) return;
    track(eventType, `/demo-erp/${page.toLowerCase()}`);
  }, [page, sessionId, visitorId, websiteOpen]);

  useEffect(() => {
    const onPageHide = () => {
      window.sessionStorage.setItem(closedSessionStorageKey, 'true');
      void finalizeSession(sessionId, true);
    };
    const onPageShow = (event) => {
      if (event.persisted && window.sessionStorage.getItem(closedSessionStorageKey) === 'true') {
        const nextSessionId = createId();
        window.sessionStorage.setItem(sessionStorageKey, nextSessionId);
        window.sessionStorage.removeItem(closedSessionStorageKey);
        setSessionId(nextSessionId);
      }
    };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [sessionId, visitorId, companyId]);

  const toggleWebsite = async () => {
    setError('');
    if (websiteOpen) {
      if (!await finalizeSession(sessionId)) return;
      window.sessionStorage.setItem(closedSessionStorageKey, 'true');
      setWebsiteOpen(false);
      setMessage('Website closed. Reopen it to simulate a repeated visit.');
      return;
    }
    const nextSessionId = createId();
    window.sessionStorage.setItem(sessionStorageKey, nextSessionId);
    window.sessionStorage.removeItem(closedSessionStorageKey);
    setSessionId(nextSessionId);
    setWebsiteOpen(true);
    setMessage('Website reopened in a new session.');
  };

  const updateNested = (section, field, value) => {
    setForm((current) => ({ ...current, [section]: { ...current[section], [field]: value } }));
  };

  const submitContact = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    let submissionRequest;
    try {
      submissionRequest = api('/activities/contact', {
        method: 'POST',
        keepalive: true,
        body: JSON.stringify({ ...form, visitorId, sessionId })
      });
      pendingActivityRequests.current.add(submissionRequest);
      const result = await submissionRequest;
      setCompanyId(result.company.id);
      window.localStorage.setItem(companyStorageKey, result.company.id);
      setSignals((current) => [{ _id: `contact-${Date.now()}`, eventType: 'Contact Form Submission', visitedPage: '/demo-erp/contact', timestamp: new Date().toISOString() }, ...current].slice(0, 10));
      setMessage(`Thanks. Your enquiry was received for ${result.company.name}; assignment status: ${result.routing.status.toLowerCase()}.`);
      setForm(initialForm);
    } catch (submissionError) {
      setError(submissionError.message);
    } finally {
      if (submissionRequest) pendingActivityRequests.current.delete(submissionRequest);
      setSubmitting(false);
    }
  };

  const downloadBrochure = async () => {
    await track('Brochure Download', '/demo-erp/brochure');
    const content = [
      'LeadLoom Jewellery ERP',
      '',
      'A demonstration overview of inventory, sales, customer, and business workflows.',
      'This sample brochure contains illustrative product information only.'
    ].join('\n');
    const href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = 'leadloom-jewellery-erp-brochure.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 0);
  };

  const heading = {
    Home: 'Jewellery operations, connected.',
    Product: 'One workspace for your ERP operations.',
    Pricing: 'Choose a plan that fits your business.',
    About: 'Built around jewellery business workflows.',
    Contact: 'Talk to our team.'
  }[page];

  return <div className="min-h-screen bg-alice font-sans text-charcoal">
    <header className="bg-charcoal text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div><p className="text-xs uppercase tracking-[0.2em] text-white/65">LeadLoom Demo</p><p className="text-lg font-bold">Jewellery ERP</p></div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <nav className="flex flex-wrap gap-1">{pages.map((item) => <button key={item} onClick={() => { setPage(item); setError(''); setMessage(''); }} className={`rounded px-3 py-2 text-sm ${page === item ? 'bg-cyan text-white' : 'text-white/80 hover:bg-white/10'}`}>{item}</button>)}</nav>
          <Link to={user ? '/dashboard' : '/login'} className="whitespace-nowrap rounded-lg bg-alice px-4 py-2 text-sm font-semibold text-dark-cyan transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alice">
            {user ? 'Back to Dashboard' : 'Workspace Sign In'}
          </Link>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-6">
      <section className="sticky top-0 z-20 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Simulated visitor ID<input value={visitorId} onChange={(event) => { const nextVisitorId = event.target.value; setVisitorId(nextVisitorId); window.localStorage.setItem(visitorStorageKey, nextVisitorId); if (nextVisitorId !== visitorId) { setCompanyId(''); window.localStorage.removeItem(companyStorageKey); } }} className="mt-1 text-sm normal-case" /></label>
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current session ID<input readOnly value={sessionId} className="mt-1 font-mono text-xs normal-case" /></label>
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Simulated company ID<input value={companyId} onChange={(event) => { setCompanyId(event.target.value); window.localStorage.setItem(companyStorageKey, event.target.value); }} placeholder="Assigned after enquiry" className="mt-1 text-sm normal-case" /></label>
        <button onClick={toggleWebsite} className="secondary self-end">{websiteOpen ? 'Close Website' : 'Reopen Website'}</button>
      </section>
      {(error || message) && <div className={`rounded-md px-4 py-3 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{error || message}</div>}
      {!websiteOpen ? <section className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm"><h1 className="text-2xl font-bold">Demo storefront is closed</h1><p className="mt-2 text-slate-600">Reopen the website to start a new simulated visitor session.</p></section> : <>
      <section className="grid gap-6 overflow-hidden rounded-xl bg-white shadow-sm lg:grid-cols-[1.1fr_0.9fr]">
        <div className="flex flex-col justify-center p-8 md:p-12">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan">LeadLoom for jewellery businesses</p>
          <h1 className="mt-4 max-w-xl text-4xl font-bold leading-tight md:text-5xl">{heading}</h1>
          <p className="mt-5 max-w-xl text-slate-600">Connect customer enquiries with company records and sales follow-up. This demonstration site records visitor activity for the LeadLoom workspace.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button className="primary" onClick={() => setPage('Contact')}>Request a conversation</button>
            <button className="secondary" onClick={downloadBrochure}>Download brochure</button>
          </div>
        </div>
        <div className="min-h-72 bg-gradient-to-br from-cyan/20 via-alice to-charcoal/10 p-8">
          <div className="flex h-full min-h-72 flex-col justify-between rounded-lg border border-white/80 bg-white/70 p-6 backdrop-blur">
            <div><p className="text-sm font-semibold text-cyan">Workspace preview</p><p className="mt-2 text-2xl font-bold">Your business at a glance</p><p className="mt-2 text-sm text-slate-600">Inventory • Customers • Sales • Follow-up</p></div>
            <div className="grid grid-cols-2 gap-3">
              {['Orders','Customers','Products','Enquiries'].map((label, index) => <div key={label} className="rounded-md bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{['01','02','03','04'][index]}</p></div>)}
            </div>
          </div>
        </div>
      </section>
      {page === 'Product' && <section className="grid gap-4 md:grid-cols-3">{[['Inventory control','Track products and stock movement.'],['Sales workflows','Keep orders and customer follow-up connected.'],['Business visibility','Review operational information in one place.']].map(([title, detail]) => <article key={title} className="card"><h2 className="font-bold">{title}</h2><p className="mt-2 text-sm text-slate-600">{detail}</p></article>)}</section>}
      {page === 'Pricing' && <section className="card max-w-2xl"><h2 className="text-xl font-bold">Plans configured for your needs</h2><p className="mt-2 text-slate-600">Contact our team for a product walkthrough and pricing details. No prices are displayed in this demo.</p></section>}
      {page === 'About' && <section className="card max-w-3xl"><h2 className="text-xl font-bold">A focused jewellery ERP demonstration</h2><p className="mt-2 text-slate-600">This sample illustrates how a jewellery business website can connect an enquiry with company, contact, and sales follow-up records.</p></section>}
      {page === 'Contact' && <section className="grid gap-6 lg:grid-cols-[0.7fr_1.3fr]"><div className="card"><h2 className="text-xl font-bold">Start a conversation</h2><p className="mt-2 text-sm text-slate-600">Share your company and contact details. Our demonstration workflow records the enquiry and routes it for Sales Manager review.</p></div><form onSubmit={submitContact} className="grid gap-3 rounded-lg bg-white p-6 shadow-sm md:grid-cols-2">
        <h2 className="text-xl font-bold md:col-span-2">Contact enquiry</h2>
        {['name','website','industry','location'].map((field) => <label key={field} className="text-sm capitalize">{field === 'name' ? 'Company name' : field}<input required={['name','industry','location'].includes(field)} type={field === 'website' ? 'url' : 'text'} value={form.company[field]} onChange={(event) => updateNested('company', field, event.target.value)} /></label>)}
        {['firstName','lastName','email','phone','designation'].map((field) => <label key={field} className="text-sm capitalize">{field.replace(/([A-Z])/g,' $1')}<input required={['firstName','lastName','email'].includes(field)} type={field === 'email' ? 'email' : 'text'} value={form.contact[field]} onChange={(event) => updateNested('contact', field, event.target.value)} /></label>)}
        <label className="text-sm md:col-span-2">Subject<input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} /></label>
        <label className="text-sm md:col-span-2">How can we help?<textarea rows="4" maxLength="2000" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
        <button type="submit" disabled={submitting} className="primary md:col-span-2">{submitting ? 'Sending...' : 'Send enquiry'}</button>
      </form></section>}
      </>}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Visitor signal log</h2><p className="text-sm text-slate-500">Successful events received from the activity API.</p></div><span className="text-xs tabular-nums text-slate-500">{signals.length} recent signals</span></div>
        {signals.length ? <ol className="mt-3 divide-y divide-slate-100">{signals.map((signal) => <li key={signal._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div><span className="font-medium">{signal.eventType}</span><span className="ml-2 text-slate-500">{signal.visitedPage}</span></div><time className="text-xs tabular-nums text-slate-500">{new Date(signal.timestamp).toLocaleString()}</time></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No successful visitor events in this page session yet.</p>}
      </section>
    </main>
    <footer className="mt-10 bg-charcoal px-5 py-6 text-center text-sm text-white/70">LeadLoom demo ERP • Sample visitor tracking</footer>
  </div>;
}
