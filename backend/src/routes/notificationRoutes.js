import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { getNotifications, markRead, markReadAll } from '../controllers/notificationController.js';

const router = Router();
router.use(protect);
router.get('/', getNotifications);
router.patch('/read-all', markReadAll);
router.patch('/:id/read', validateObjectId(), markRead);

export default router;
