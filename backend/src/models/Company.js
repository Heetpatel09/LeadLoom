import mongoose from 'mongoose';

export const COMPANY_SIZES = ['Small', 'Medium', 'Large'];
export const COMPANY_STATUSES = ['Prospect', 'Customer', 'Inactive'];
export const INTENT_TIERS = ['Low Intent', 'Medium Intent', 'High Intent'];
export const DELETION_STATUSES = ['None', 'Pending Deletion'];

const companySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 180 },
  website: { type: String, trim: true, maxlength: 500, default: null },
  industry: { type: String, required: true, trim: true, maxlength: 120 },
  location: { type: String, required: true, trim: true, maxlength: 180 },
  employeeCount: { type: Number, min: 0, default: null },
  annualRevenue: { type: Number, min: 0, default: null },
  companySize: { type: String, enum: COMPANY_SIZES, default: null },
  status: { type: String, enum: COMPANY_STATUSES, default: 'Prospect' },
  intentScore: { type: Number, min: 0, max: 100, default: 0 },
  intentTier: { type: String, enum: INTENT_TIERS, default: 'Low Intent' },
  intentScoreBreakdown: {
    type: [{
      eventType: { type: String, required: true },
      activityCount: { type: Number, required: true, min: 0 },
      points: { type: Number, required: true, min: 0 }
    }],
    default: []
  },
  intentCycleStartedAt: { type: Date, default: null },
  intentLastActivityAt: { type: Date, default: null },
  intentScoreUpdatedAt: { type: Date, default: null },
  intentScoredSessions: { type: [String], default: [], select: false },
  assignedManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  isArchived: { type: Boolean, default: false },
  deletionRequested: { type: Boolean, default: false },
  deletionStatus: { type: String, enum: DELETION_STATUSES, default: 'None' },
  deletionRequestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  deletionRequestedAt: { type: Date, default: null }
}, { timestamps: true });

companySchema.index({ name: 'text' });
companySchema.index({ industry: 1, location: 1, companySize: 1, status: 1 });
companySchema.index({ intentScore: -1 });
companySchema.index({ annualRevenue: -1 });
companySchema.index({ assignedManager: 1, isArchived: 1 });
companySchema.index({ assignedTo: 1, isArchived: 1 });

export default mongoose.model('Company', companySchema);
