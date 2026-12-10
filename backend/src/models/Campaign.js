import mongoose from 'mongoose';
import { COMPANY_SIZES } from './Company.js';

export const CAMPAIGN_STATUSES = ['Draft', 'Active', 'Completed'];

const campaignSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, default: '' },
  targetIndustry: { type: String, trim: true, default: '' },
  targetLocation: { type: String, trim: true, default: '' },
  targetCompanySizes: { type: [{ type: String, enum: COMPANY_SIZES }], default: [] },
  minimumIntentScore: { type: Number, min: 0, max: 100, default: 0 },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  status: { type: String, enum: CAMPAIGN_STATUSES, default: 'Draft' },
  targetEnquiryGoal: { type: Number, min: 0, default: 5 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isArchived: { type: Boolean, default: false }
}, { timestamps: true });

campaignSchema.index({ status: 1, isArchived: 1 });
campaignSchema.index({ createdBy: 1 });

export default mongoose.model('Campaign', campaignSchema);
