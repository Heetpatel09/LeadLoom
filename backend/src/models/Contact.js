import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true, maxlength: 80 },
  lastName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 180 },
  phone: { type: String, trim: true, maxlength: 40, default: null },
  designation: { type: String, trim: true, maxlength: 120, default: null },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true }
}, { timestamps: true });

contactSchema.index({ companyId: 1 });
contactSchema.index({ email: 1 });
contactSchema.index({ firstName: 1, lastName: 1 });

export default mongoose.model('Contact', contactSchema);
