import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
export default function Layout() {
  const { user, logout } = useAuth();
  const manager = ['Admin', 'Sales Manager'].includes(user.role);
  const navigation = [
    ['/dashboard', 'Dashboard'],
    ['/companies', 'Companies'],
    ['/contacts', 'Contacts'],
    ['/leads', 'Leads'],
    ['/campaigns', 'Campaigns'],
    ...(manager ? [['/users', 'Users'], ['/assignment-requests', 'Assignment Requests']] : []),
    ['/demo-erp', 'Demo ERP'],
    ['/profile', 'Profile']
  ];
  const navClass = ({ isActive }) => `block rounded px-3 py-2 text-sm ${isActive ? 'bg-alice font-semibold text-dark-cyan' : 'text-charcoal hover:bg-slate-100'}`;
  return <div className="min-h-screen bg-alice">
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-6">
        <NavLink to="/dashboard" className="text-xl font-bold text-charcoal">LeadLoom</NavLink>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-600 sm:inline">{user.name} · {user.role}</span>
          <button onClick={logout} className="border border-slate-300 px-3 py-1 text-sm text-charcoal hover:bg-slate-50">Sign out</button>
        </div>
      </div>
      <nav aria-label="Mobile navigation" className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 md:hidden">
        {navigation.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `shrink-0 rounded px-3 py-2 text-sm ${isActive ? 'bg-alice font-semibold text-dark-cyan' : 'text-charcoal'}`}>{label}</NavLink>)}
      </nav>
    </header>
    <div className="flex min-h-[calc(100vh-65px)]">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <nav aria-label="Workspace navigation" className="sticky top-24 space-y-1">
          {navigation.map(([to, label]) => <NavLink key={to} to={to} className={navClass}>{label}</NavLink>)}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6"><Outlet /></main>
    </div>
  </div>;
}
