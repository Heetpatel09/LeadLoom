import Notification from '../models/Notification.js';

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
