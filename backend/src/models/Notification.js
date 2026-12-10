import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'HIGH_INTENT',
  'LEAD_ASSIGNED',
  'TASK_DUE_SOON',
  'LEAD_STATUS_CHANGED',
  'CAMPAIGN_TARGET_REACHED',
  'USER_DEACTIVATED',
  'USER_DELETED',
  'COMPANY_REVIEW_REQUESTED',
  'LEAD_ASSIGNMENT_REQUESTED',
  'LEAD_ASSIGNMENT_UNASSIGNED'
];

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  entityType: { type: String, default: 'User' },
  entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
  isRead: { type: Boolean, default: false }
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ type: 1, createdAt: -1 });
export default mongoose.model('Notification', notificationSchema);
