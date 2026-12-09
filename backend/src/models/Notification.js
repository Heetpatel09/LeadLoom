import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['USER_DEACTIVATED', 'USER_DELETED', 'COMPANY_REVIEW_REQUESTED'], required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  entityType: { type: String, default: 'User' },
  entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
  isRead: { type: Boolean, default: false }
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
export default mongoose.model('Notification', notificationSchema);
