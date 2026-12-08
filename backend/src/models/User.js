import mongoose from 'mongoose';

export const ROLES = ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'Sales Representative' },
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  isActive: { type: Boolean, default: false }
}, { timestamps: true });

userSchema.index({ role: 1 });
userSchema.index({ managerId: 1 });

export default mongoose.model('User', userSchema);
