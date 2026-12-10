import mongoose from 'mongoose';
import Notification, { NOTIFICATION_TYPES } from '../models/Notification.js';
import AppError from '../utils/AppError.js';
import { emitAllNotificationsRead, emitNotificationRead } from './notificationService.js';

export const listNotifications = async (actor, query = {}) => {
  const filter = { userId: actor._id };
  if (query.isRead !== undefined) {
    if (!['true', 'false'].includes(query.isRead)) throw new AppError('isRead must be true or false', 400);
    filter.isRead = query.isRead === 'true';
  }
  if (query.type) {
    if (!NOTIFICATION_TYPES.includes(query.type)) throw new AppError('Invalid notification type', 400);
    filter.type = query.type;
  }
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: actor._id, isRead: false })
  ]);
  return { notifications, unreadCount, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const markNotificationRead = async (actor, notificationId) => {
  if (!mongoose.isValidObjectId(notificationId)) throw new AppError('Invalid notification identifier', 400);
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId: actor._id },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!notification) throw new AppError('Notification not found', 404);
  const unreadCount = await Notification.countDocuments({ userId: actor._id, isRead: false });
  emitNotificationRead(actor._id, [notification._id], unreadCount);
  return { notification, unreadCount };
};

export const markAllNotificationsRead = async (actor) => {
  const result = await Notification.updateMany(
    { userId: actor._id, isRead: false },
    { $set: { isRead: true } }
  );
  emitAllNotificationsRead(actor._id);
  return { modifiedCount: result.modifiedCount, unreadCount: 0 };
};
