import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { getContacts, addContact, getContactById, patchContact, removeContact } from '../controllers/contactController.js';

const router = Router();
router.use(protect);
router.route('/').get(authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'), getContacts)
  .post(authorize('Admin', 'Sales Manager', 'Sales Representative'), addContact);
router.route('/:id').get(authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'), validateObjectId(), getContactById)
  .patch(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), patchContact)
  .put(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), patchContact)
  .delete(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), removeContact);

export default router;
