import Notification from '../models/Notification.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { emitToUser } from '../config/socket.js';

export const createNotification = async (payload) => {
  const notification = await Notification.create(payload);
  emitToUser(notification.userId.toString(), 'notification:new', notification.toObject());
  return notification;
};

export const createNotifications = async (payloads) => {
  const notifications = await Notification.insertMany(payloads);
  notifications.forEach((notification) => {
    emitToUser(notification.userId.toString(), 'notification:new', notification.toObject());
  });
  return notifications;
};

export const emitNotificationRead = (userId, notificationIds, unreadCount) => {
  emitToUser(userId.toString(), 'notification:read', { notificationIds, unreadCount });
};

export const emitAllNotificationsRead = (userId) => {
  emitToUser(userId.toString(), 'notification:read-all', { unreadCount: 0 });
};

export const markNotificationsRead = async (filter) => {
  const notifications = await Notification.find({ ...filter, isRead: false }).select('_id userId');
  if (!notifications.length) return 0;
  const result = await Notification.updateMany(
    { _id: { $in: notifications.map(({ _id }) => _id) }, isRead: false },
    { $set: { isRead: true } }
  );
  const notificationsByUser = new Map();
  for (const notification of notifications) {
    const userId = notification.userId.toString();
    if (!notificationsByUser.has(userId)) notificationsByUser.set(userId, []);
    notificationsByUser.get(userId).push(notification._id);
  }
  for (const [userId, notificationIds] of notificationsByUser) {
    const unreadCount = await Notification.countDocuments({ userId, isRead: false });
    emitNotificationRead(userId, notificationIds, unreadCount);
  }
  return result.modifiedCount;
};

export const deleteNotifications = async (filter) => {
  const notifications = await Notification.find(filter).select('_id userId isRead');
  if (!notifications.length) return 0;
  const result = await Notification.deleteMany({ _id: { $in: notifications.map(({ _id }) => _id) } });
  const notificationsByUser = new Map();
  for (const notification of notifications) {
    const userId = notification.userId.toString();
    if (!notificationsByUser.has(userId)) notificationsByUser.set(userId, []);
    notificationsByUser.get(userId).push(notification);
  }
  for (const [userId, records] of notificationsByUser) {
    const unreadCount = await Notification.countDocuments({ userId, isRead: false });
    emitToUser(userId, 'notification:removed', {
      notificationIds: records.map(({ _id }) => _id),
      unreadCount
    });
  }
  return result.deletedCount;
};

export const notifyUserLifecycle = ({ recipientId, type, subject }) => {
  if (!recipientId) return null;
  const verb = type === 'USER_DEACTIVATED' ? 'deactivated' : 'deleted';
  return createNotification({
    userId: recipientId,
    type,
    title: `User ${verb}`,
    message: `${subject.name} (${subject.email}) was ${verb}; reassign or clear linked records before removal.`,
    entityType: 'User',
    entityId: subject._id
  });
};

export const notifyAdminsCompanyReview = async (company) => {
  const admins = await User.find({ role: 'Admin', isActive: true }).select('_id');
  if (!admins.length) throw new AppError('No active Admin is available to review this company', 503);
  return createNotifications(admins.map(({ _id }) => ({
    userId: _id,
    type: 'COMPANY_REVIEW_REQUESTED',
    title: 'Company review requested',
    message: `${company.name} was added by a Sales Manager and is ready for Admin review.`,
    entityType: 'Company',
    entityId: company._id
  })));
};
