import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSocket } from '../context/SocketContext.jsx';
import FilterSortToolbar from '../components/ui/FilterSortToolbar.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

const TYPES = [
  'HIGH_INTENT', 'LEAD_ASSIGNED', 'TASK_DUE_SOON', 'LEAD_STATUS_CHANGED', 'CAMPAIGN_TARGET_REACHED',
  'COMPANY_REVIEW_REQUESTED', 'USER_DEACTIVATED', 'USER_DELETED', 'LEAD_ASSIGNMENT_REQUESTED', 'LEAD_ASSIGNMENT_UNASSIGNED'
];

const entityLink = (notification) => {
  if (!notification.entityId) return null;
  const id = notification.entityId;
  if (notification.entityType === 'Company') return `/companies/${id}`;
  if (notification.entityType === 'Lead') return `/leads?focus=${id}`;
  if (notification.entityType === 'Task') return `/tasks?focus=${id}`;
  if (notification.entityType === 'Campaign') return `/campaigns/${id}`;
  return null;
};

export default function NotificationsPage() {
  const { notifications, unreadCount, notificationError, refreshNotifications, markRead, markAllRead } = useSocket();
  const [filters, setFilters] = useState({ isRead: '', type: '' });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    refreshNotifications({ page, limit: 20, ...(filters.isRead ? { isRead: filters.isRead } : {}), ...(filters.type ? { type: filters.type } : {}) })
      .then((data) => setPagination(data.pagination))
      .catch((err) => setError(err.message));
  }, [filters, page, refreshNotifications]);

  const handleRead = async (id) => {
    setError('');
    try {
      await markRead(id);
      const data = await refreshNotifications();
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReadAll = async () => {
    setError('');
    try {
      await markAllRead();
      const data = await refreshNotifications();
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredNotifications = filters.isRead || filters.type
    ? notifications.filter((item) =>
      (!filters.isRead || String(item.isRead) === filters.isRead) &&
      (!filters.type || item.type === filters.type))
    : notifications;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-charcoal">Notifications</h1><p className="text-sm text-slate-600"><span className="tabular-nums">{unreadCount}</span> unread</p></div>
      <button className="secondary" disabled={!unreadCount} onClick={handleReadAll}>Mark all as read</button>
    </div>
    {(error || notificationError) && <div role="alert" className="message error">{error || notificationError}</div>}
    <FilterSortToolbar className="grid gap-2 md:grid-cols-2">
      <select aria-label="Filter notifications" value={filters.isRead} onChange={(event) => { setFilters({ ...filters, isRead: event.target.value }); setPage(1); }}>
        <option value="">All notifications</option><option value="false">Unread</option><option value="true">Read</option>
      </select>
      <select aria-label="Filter by notification type" value={filters.type} onChange={(event) => { setFilters({ ...filters, type: event.target.value }); setPage(1); }}>
        <option value="">All types</option>{TYPES.map((type) => <option key={type}>{type}</option>)}
      </select>
    </FilterSortToolbar>
    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {filteredNotifications.map((item) => {
        const href = entityLink(item);
        const content = <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div><div className="flex flex-wrap items-center gap-2"><strong className="text-charcoal">{item.title}</strong><StatusBadge>{item.type}</StatusBadge>{!item.isRead && <span className="h-2 w-2 rounded-full bg-cyan" aria-label="Unread" />}</div><p className="mt-1 text-sm text-slate-600">{item.message}</p></div>
          <time className="shrink-0 text-xs tabular-nums text-slate-500" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
        </div>;
        return <article key={item._id} className={`p-4 ${item.isRead ? '' : 'bg-[#DBEEFA]/40'}`}>
          {href ? <Link to={href} onClick={() => { if (!item.isRead) handleRead(item._id); }} className="block rounded focus:outline-none focus:ring-2 focus:ring-cyan">{content}</Link> : content}
          {!item.isRead && <button className="mt-2 px-0 py-1 text-xs font-semibold text-cyan hover:underline" onClick={() => handleRead(item._id)}>Mark read</button>}
        </article>;
      })}
      {!filteredNotifications.length && <div className="p-10 text-center text-sm text-slate-500">No notifications match these filters.</div>}
    </div>
    <div className="flex items-center justify-between text-sm text-slate-600"><span><span className="tabular-nums">{pagination.total}</span> notifications · Page <span className="tabular-nums">{pagination.page || 1}</span> of <span className="tabular-nums">{pagination.totalPages || 1}</span></span>
      <div className="flex gap-2"><button className="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
    </div>
  </div>;
}
