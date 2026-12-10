import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { addTask, checkReminders, getTaskById, getTasks, patchTask, removeTask } from '../controllers/taskController.js';

const router = Router();
router.use(protect, authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'));
router.get('/', getTasks);
router.post('/', addTask);
router.post('/check-reminders', authorize('Admin'), checkReminders);
router.route('/:id')
  .get(validateObjectId(), getTaskById)
  .patch(validateObjectId(), patchTask)
  .delete(validateObjectId(), authorize('Admin'), removeTask);

export default router;
