import mongoose from 'mongoose';

const leadAssignmentRequestSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, unique: true },
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  attemptedManagerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  status: { type: String, enum: ['Pending', 'Accepted', 'Unassigned'], default: 'Pending' },
  resolvedAt: { type: Date, default: null }
}, { timestamps: true });

leadAssignmentRequestSchema.index({ managerId: 1, status: 1, createdAt: -1 });
leadAssignmentRequestSchema.index({ companyId: 1, createdAt: -1 });

export default mongoose.model('LeadAssignmentRequest', leadAssignmentRequestSchema);
