import mongoose from 'mongoose';

const campaignAccountSchema = new mongoose.Schema({
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  enquiriesCount: { type: Number, min: 0, default: 0 },
  convertedLeadsCount: { type: Number, min: 0, default: 0 },
  addedAt: { type: Date, default: Date.now }
}, { timestamps: true });

campaignAccountSchema.index({ campaignId: 1, companyId: 1 }, { unique: true });
campaignAccountSchema.index({ companyId: 1 });

export default mongoose.model('CampaignAccount', campaignAccountSchema);
