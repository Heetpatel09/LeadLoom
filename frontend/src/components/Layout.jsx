import { Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';

export default function Layout() {
  const { user } = useAuth();
  return <div className="min-h-screen bg-alice text-charcoal">
    <Topbar />
    <div className="flex min-h-[calc(100vh-4rem)]">
      <Sidebar role={user.role} />
      <main className="min-w-0 flex-1 bg-alice px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1600px]"><Outlet /></div>
      </main>
    </div>
  </div>;
}
