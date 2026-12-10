import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';
import { api } from '../services/api.js';

const SocketContext = createContext(null);
export const useSocket = () => useContext(SocketContext);

const queryString = (query) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== '' && value !== null && value !== undefined) params.set(key, value);
  }
  return params.toString();
};

export function SocketProvider({ children }) {
  const { session } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationError, setNotificationError] = useState('');
  const queryRef = useRef({ page: 1, limit: 20 });
  const requestId = useRef(0);

  const refreshNotifications = useCallback(async (query = queryRef.current) => {
    const request = ++requestId.current;
    queryRef.current = query;
    const data = await api(`/notifications?${queryString(query)}`, { token: session?.token });
    if (request === requestId.current) {
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    }
    return data;
  }, [session?.token]);

  const markRead = useCallback(async (id) => {
    const data = await api(`/notifications/${id}/read`, { token: session?.token, method: 'PATCH' });
    setNotifications((current) => current.map((item) => item._id === id ? data.notification : item));
    setUnreadCount(data.unreadCount);
    return data.notification;
  }, [session?.token]);

  const markAllRead = useCallback(async () => {
    const data = await api('/notifications/read-all', { token: session?.token, method: 'PATCH' });
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(data.unreadCount);
  }, [session?.token]);

  useEffect(() => {
    if (!session?.token) {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationError('');
      queryRef.current = { page: 1, limit: 20 };
      return undefined;
    }

    let active = true;
    let loadingInitial = true;
    const queuedEvents = [];
    const initialRequest = ++requestId.current;
    const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5001', {
      auth: { token: session.token }
    });
    socket.on('notification:new', (notification) => {
      if (loadingInitial) {
        queuedEvents.push(notification);
        return;
      }
      const currentQuery = queryRef.current;
      const matches = (!currentQuery.isRead || currentQuery.isRead === 'false') &&
        (!currentQuery.type || currentQuery.type === notification.type);
      if (matches && Number(currentQuery.page) === 1) {
        setNotifications((current) => [notification, ...current.filter((item) => item._id !== notification._id)]
          .slice(0, Number(currentQuery.limit) || 20));
      }
      setUnreadCount((count) => count + 1);
    });
    socket.on('notification:read', ({ notificationIds, unreadCount: count }) => {
      const readIds = new Set(notificationIds.map(String));
      setNotifications((current) => current.map((item) => readIds.has(String(item._id)) ? { ...item, isRead: true } : item));
      setUnreadCount(count);
    });
    socket.on('notification:read-all', ({ unreadCount: count }) => {
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(count);
    });
    socket.on('notification:removed', ({ notificationIds, unreadCount: count }) => {
      const removedIds = new Set(notificationIds.map(String));
      setNotifications((current) => current.filter((item) => !removedIds.has(String(item._id))));
      setUnreadCount(count);
    });
    socket.on('connect', () => setNotificationError(''));
    socket.on('connect_error', (error) => setNotificationError(error.message));

    api('/notifications?page=1&limit=20', { token: session.token })
      .then((data) => {
        if (!active) return;
        const newEvents = queuedEvents.filter((item) => !data.notifications.some((saved) => saved._id === item._id));
        if (initialRequest === requestId.current) {
          setNotifications((current) => {
            const unique = new Map([...newEvents, ...data.notifications, ...current].map((item) => [item._id, item]));
            return [...unique.values()].slice(0, 20);
          });
          setUnreadCount(data.unreadCount + newEvents.filter((item) => !item.isRead).length);
        }
        loadingInitial = false;
        setNotificationError('');
      })
      .catch((error) => {
        if (active) setNotificationError(error.message);
        loadingInitial = false;
      });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [session?.token]);

  return <SocketContext.Provider value={{
    notifications,
    unreadCount,
    notificationError,
    refreshNotifications,
    markRead,
    markAllRead
  }}>{children}</SocketContext.Provider>;
}
