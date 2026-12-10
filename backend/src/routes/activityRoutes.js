import { Router } from 'express';
import { authorize, optionalProtect, protect } from '../middleware/authMiddleware.js';
import { getActivities, addActivity, submitVisitorContactForm } from '../controllers/activityController.js';

const router = Router();
router.get('/', protect, authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'), getActivities);
router.post('/', optionalProtect, addActivity);
router.post('/contact', optionalProtect, submitVisitorContactForm);

export default router;
