import { NavLink } from 'react-router-dom';

const links = [
  { to: '/dashboard', label: 'Dashboard', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/companies', label: 'Companies', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/contacts', label: 'Contacts', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/leads', label: 'Leads', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/tasks', label: 'Tasks', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/campaigns', label: 'Campaigns', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/requests', label: 'Requests', roles: ['Admin', 'Sales Manager'] },
  { to: '/notifications', label: 'Notifications', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] },
  { to: '/users', label: 'Users', roles: ['Admin', 'Sales Manager'] },
  { to: '/demo-erp', label: 'Demo ERP', roles: ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'] }
];

export default function Sidebar({ role, mobile = false }) {
  const navigation = links.filter((item) => item.roles.includes(role));
  const linkClass = ({ isActive }) => `block border-l-4 px-3 py-2.5 text-sm font-medium transition ${isActive ? 'border-[#2D898B] bg-[#DBEEFA]/70 text-[#2D898B]' : 'border-transparent text-charcoal hover:bg-slate-50'}`;

  if (mobile) return <nav aria-label="Mobile workspace navigation" className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 md:hidden">
    {navigation.map(({ to, label }) => <NavLink key={to} to={to} end={to === '/dashboard'} className={({ isActive }) => `shrink-0 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-alice font-semibold text-dark-cyan' : 'text-charcoal'}`}>{label}</NavLink>)}
  </nav>;

  return <aside className="hidden w-60 shrink-0 border-r border-slate-200/70 bg-white md:block">
    <nav aria-label="Workspace navigation" className="sticky top-16 space-y-1 px-3 py-5">
      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Workspace</p>
      {navigation.map(({ to, label }) => <NavLink key={to} to={to} end={to === '/dashboard'} className={linkClass}>{label}</NavLink>)}
    </nav>
  </aside>;
}
