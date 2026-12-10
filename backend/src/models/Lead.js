import mongoose from 'mongoose';

export const LEAD_STAGES = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation', 'Converted', 'Lost'];
export const APPROVAL_STATUSES = ['Pending', 'Approved'];

const leadSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  stage: { type: String, enum: LEAD_STAGES, default: 'New' },
  estimatedValue: { type: Number, min: 0, default: 0 },
  followUpDate: { type: Date, default: null },
  notes: [{
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now }
  }],
  convertedAt: { type: Date, default: null },
  approvalStatus: { type: String, enum: APPROVAL_STATUSES, default: 'Approved' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null }
}, { timestamps: true });

leadSchema.index({ companyId: 1 });
leadSchema.index({ assignedTo: 1, stage: 1 });
leadSchema.index({ stage: 1, createdAt: -1 });
leadSchema.index({ approvalStatus: 1, createdAt: -1 });

export default mongoose.model('Lead', leadSchema);
