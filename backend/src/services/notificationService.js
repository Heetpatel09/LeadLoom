import Notification from '../models/Notification.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

export const notifyUserLifecycle = ({ recipientId, type, subject }) => {
  if (!recipientId) return null;
  const verb = type === 'USER_DEACTIVATED' ? 'deactivated' : 'deleted';
  return Notification.create({
    userId: recipientId,
    type,
    title: `User ${verb}`,
    message: `${subject.name} (${subject.email}) was ${verb}; reassign or clear linked records before removal.`,
    entityId: subject._id
  });
};

export const notifyAdminsCompanyReview = async (company) => {
  const admins = await User.find({ role: 'Admin', isActive: true }).select('_id');
  if (!admins.length) throw new AppError('No active Admin is available to review this company', 503);
  return Notification.insertMany(admins.map(({ _id }) => ({
    userId: _id,
    type: 'COMPANY_REVIEW_REQUESTED',
    title: 'Company review requested',
    message: `${company.name} was added by a Sales Manager and is ready for Admin review.`,
    entityType: 'Company',
    entityId: company._id
  })));
};
