import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
export default function Layout() {
  const { user, logout } = useAuth();
  const manager = ['Admin', 'Sales Manager'].includes(user.role);
  return <div className="min-h-screen">
    <header className="sticky top-0 z-20 bg-charcoal text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <NavLink to="/profile" className="text-xl font-bold">LeadLoom</NavLink>
        <nav className="flex items-center gap-4 text-sm">
          <NavLink to="/profile">Profile</NavLink><NavLink to="/companies">Companies</NavLink>
          <NavLink to="/contacts">Contacts</NavLink><NavLink to="/leads">Leads</NavLink><NavLink to="/campaigns">Campaigns</NavLink><NavLink to="/demo-erp">Demo ERP</NavLink>
          {manager && <><NavLink to="/users">Users</NavLink><NavLink to="/assignment-requests">Assignment Requests</NavLink></>}
          <span className="hidden text-white/75 sm:inline">{user.role}</span>
          <button onClick={logout} className="border border-white/40 px-3 py-1">Sign out</button>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-7xl p-6"><Outlet /></main>
  </div>;
}
