import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

const notificationHref = (notification) => {
  if (!notification.entityId) return '/notifications';
  if (notification.entityType === 'Company') return `/companies/${notification.entityId}`;
  if (notification.entityType === 'Lead') return `/leads?focus=${notification.entityId}`;
  if (notification.entityType === 'Task') return `/tasks?focus=${notification.entityId}`;
  if (notification.entityType === 'Campaign') return `/campaigns/${notification.entityId}`;
  return '/notifications';
};

export default function Layout() {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, notificationError } = useSocket();
  const [bellOpen, setBellOpen] = useState(false);
  const manager = ['Admin', 'Sales Manager'].includes(user.role);
  const navigation = [
    ['/dashboard', 'Dashboard'],
    ['/companies', 'Companies'],
    ['/contacts', 'Contacts'],
    ['/leads', 'Leads'],
    ['/tasks', 'Tasks'],
    ['/notifications', 'Notifications'],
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
          <div className="relative">
            <button type="button" aria-label={`Notifications, ${unreadCount} unread`} aria-expanded={bellOpen} onClick={() => setBellOpen((open) => !open)} className="relative border border-slate-200 bg-white px-3 py-2 text-charcoal hover:bg-alice">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
              {unreadCount > 0 && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-cyan px-1.5 py-0.5 text-center text-xs font-bold tabular-nums text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            {bellOpen && <section aria-label="Recent notifications" className="absolute right-0 top-12 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
              <div className="flex items-center justify-between"><h2 className="font-semibold text-charcoal">Notifications</h2><span className="text-xs tabular-nums text-slate-500">{unreadCount} unread</span></div>
              {notificationError && <p role="alert" className="mt-2 text-xs text-red-700">{notificationError}</p>}
              <div className="mt-2 max-h-80 divide-y divide-slate-100 overflow-auto">
                {notifications.slice(0, 5).map((notification) => <Link key={notification._id} to={notificationHref(notification)} onClick={() => setBellOpen(false)} className="block rounded px-2 py-3 hover:bg-alice">
                  <div className="flex items-center gap-2"><span className="truncate text-sm font-medium text-charcoal">{notification.title}</span>{!notification.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-cyan" />}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{notification.message}</p>
                  <time className="mt-1 block text-[11px] tabular-nums text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time>
                </Link>)}
                {!notifications.length && <p className="p-4 text-center text-sm text-slate-500">No notifications yet.</p>}
              </div>
              <Link to="/notifications" onClick={() => setBellOpen(false)} className="mt-2 block rounded bg-alice px-3 py-2 text-center text-sm font-semibold text-dark-cyan">View all notifications</Link>
            </section>}
          </div>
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
