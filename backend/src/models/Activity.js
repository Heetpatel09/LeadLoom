import mongoose from 'mongoose';

export const ACTIVITY_TYPES = [
  'Homepage Visit',
  'Product Page Visit',
  'Pricing Page Visit',
  'Brochure Download',
  'Contact Form Submission',
  'Repeated Visit'
];

const activitySchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  visitorId: { type: String, trim: true, maxlength: 120, default: null },
  sessionId: { type: String, required: true, trim: true, maxlength: 120 },
  eventType: { type: String, enum: ACTIVITY_TYPES, required: true },
  visitedPage: { type: String, required: true, trim: true, maxlength: 300 },
  timestamp: { type: Date, default: Date.now },
  scoredPoints: { type: Number, min: 0, default: null },
  scoreCycleStartedAt: { type: Date, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: null }
}, { timestamps: true });

activitySchema.index({ companyId: 1, timestamp: -1 });
activitySchema.index({ companyId: 1, sessionId: 1, eventType: 1, visitedPage: 1, timestamp: -1 });
activitySchema.index({ sessionId: 1, eventType: 1, visitedPage: 1, timestamp: -1 });
activitySchema.index({ visitorId: 1, timestamp: -1 });

export default mongoose.model('Activity', activitySchema);
