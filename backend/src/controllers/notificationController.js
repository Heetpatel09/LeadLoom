import asyncHandler from '../utils/asyncHandler.js';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../services/notificationInboxService.js';

export const getNotifications = asyncHandler(async (req, res) => res.json(await listNotifications(req.user, req.query)));
export const markRead = asyncHandler(async (req, res) => res.json(await markNotificationRead(req.user, req.params.id)));
export const markReadAll = asyncHandler(async (req, res) => res.json(await markAllNotificationsRead(req.user)));
