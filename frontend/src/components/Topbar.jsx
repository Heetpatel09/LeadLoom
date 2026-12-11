import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import NotificationBell from './NotificationBell.jsx';
import Sidebar from './Sidebar.jsx';

export default function Topbar() {
  const { user, logout } = useAuth();
  return <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white">
    <div className="flex h-16 items-center justify-between gap-3 px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link to="/dashboard" className="shrink-0 text-xl font-bold tracking-tight text-charcoal">LeadLoom</Link>
        <span className="hidden h-6 border-l border-slate-200 sm:block" />
        <span className="hidden truncate text-sm text-slate-500 sm:block">Revenue workspace</span>
      </div>
      <div className="flex items-center gap-2 sm:gap-4">
        <NotificationBell />
        <Link to="/profile" className="hidden min-w-0 rounded-lg px-2 py-1 text-right hover:bg-slate-50 sm:block">
          <span className="block max-w-40 truncate text-sm font-medium text-charcoal">{user.name}</span>
          <span className="block text-xs text-slate-500">{user.role}</span>
        </Link>
        <NavLink to="/profile" aria-label="Profile" className="grid h-9 w-9 place-items-center rounded-full bg-alice text-sm font-semibold text-dark-cyan sm:hidden">{user.name?.slice(0, 1)?.toUpperCase() || 'U'}</NavLink>
        <button type="button" onClick={logout} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-charcoal hover:bg-slate-50 sm:text-sm">Sign out</button>
      </div>
    </div>
    <Sidebar role={user.role} mobile />
  </header>;
}
