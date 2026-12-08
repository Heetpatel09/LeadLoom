import { Router } from 'express';
import { createUser, getUsers, patchUser, removeUser } from '../controllers/userController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';

const router = Router();
router.use(protect, authorize('Admin', 'Sales Manager'));
router.route('/').get(getUsers).post(createUser);
router.route('/:id').patch(validateObjectId(), patchUser).delete(validateObjectId(), removeUser);
export default router;
