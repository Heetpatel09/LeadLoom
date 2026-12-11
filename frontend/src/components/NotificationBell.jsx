import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSocket } from '../context/SocketContext.jsx';

const notificationHref = (notification) => {
  if (!notification.entityId) return '/notifications';
  if (notification.entityType === 'Company') return `/companies/${notification.entityId}`;
  if (notification.entityType === 'Lead') return `/leads?focus=${notification.entityId}`;
  if (notification.entityType === 'Task') return `/tasks?focus=${notification.entityId}`;
  if (notification.entityType === 'Campaign') return `/campaigns/${notification.entityId}`;
  return '/notifications';
};

export default function NotificationBell() {
  const { notifications, unreadCount, notificationError, markRead, markAllRead } = useSocket();
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState('');

  const readOne = async (id) => {
    setActionError('');
    try {
      await markRead(id);
    } catch (error) {
      setActionError(error.message);
    }
  };

  const readAll = async () => {
    setActionError('');
    try {
      await markAllRead();
    } catch (error) {
      setActionError(error.message);
    }
  };

  return <div className="relative">
    <button type="button" aria-label={`Notifications, ${unreadCount} unread`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative grid h-10 w-10 place-items-center rounded-lg text-dark-cyan hover:bg-alice focus:outline-none focus:ring-2 focus:ring-cyan">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-dark-cyan px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section aria-label="Recent notifications" className="absolute right-0 top-12 z-30 w-[min(23rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <div><h2 className="font-semibold text-charcoal">Notifications</h2><p className="text-xs tabular-nums text-slate-500">{unreadCount} unread</p></div>
        <button type="button" disabled={!unreadCount} onClick={readAll} className="text-xs font-semibold text-dark-cyan hover:underline disabled:text-slate-400">Mark all read</button>
      </div>
      {(notificationError || actionError) && <p role="alert" className="mt-2 text-xs text-rose-700">{actionError || notificationError}</p>}
      <div className="mt-2 max-h-80 divide-y divide-slate-100 overflow-auto">
        {notifications.slice(0, 5).map((notification) => <article key={notification._id} className="py-2">
          <div className="flex items-start justify-between gap-2">
            <Link to={notificationHref(notification)} onClick={() => setOpen(false)} className="min-w-0 flex-1 rounded px-1 py-1 hover:bg-alice">
              <span className="flex items-center gap-2"><span className="truncate text-sm font-medium text-charcoal">{notification.title}</span>{!notification.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-dark-cyan" />}</span>
              <span className="mt-1 block line-clamp-2 text-xs text-slate-600">{notification.message}</span>
              <time className="mt-1 block text-[11px] tabular-nums text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time>
            </Link>
            {!notification.isRead && <button type="button" onClick={() => readOne(notification._id)} className="mt-1 shrink-0 text-[11px] font-medium text-dark-cyan hover:underline">Mark read</button>}
          </div>
        </article>)}
        {!notifications.length && <p className="p-4 text-center text-sm text-slate-500">No notifications yet.</p>}
      </div>
      <Link to="/notifications" onClick={() => setOpen(false)} className="mt-2 block rounded-lg bg-alice px-3 py-2 text-center text-sm font-semibold text-dark-cyan">View all notifications</Link>
    </section>}
  </div>;
}
