import mongoose from 'mongoose';

export const TASK_STATUSES = ['Pending', 'In Progress', 'Completed', 'Overdue'];
export const INCOMPLETE_TASK_STATUSES = ['Pending', 'In Progress'];

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, default: '' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: TASK_STATUSES, default: 'Pending' },
  completedAt: { type: Date, default: null },
  dueSoonNotifiedAt: { type: Date, default: null },
  statusBeforeOverdue: { type: String, enum: INCOMPLETE_TASK_STATUSES, default: null, select: false }
}, { timestamps: true });

taskSchema.index({ assignedTo: 1, status: 1, dueDate: 1 });
taskSchema.index({ companyId: 1 });
taskSchema.index({ leadId: 1 });

export default mongoose.model('Task', taskSchema);
