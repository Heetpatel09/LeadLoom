import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { getLeads, addLead, getLeadById, patchLead, addNote, approveLeadById, rejectLeadById, removeLead } from '../controllers/leadController.js';

const router = Router();
router.use(protect);
router.route('/').get(authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'), getLeads)
  .post(authorize('Admin', 'Sales Manager', 'Sales Representative'), addLead);
router.route('/:id').get(authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'), validateObjectId(), getLeadById)
  .patch(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), patchLead)
  .put(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), patchLead)
  .delete(authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), removeLead);
router.post('/:id/notes', authorize('Admin', 'Sales Manager', 'Sales Representative'), validateObjectId(), addNote);
router.post('/:id/approve', authorize('Admin', 'Sales Manager'), validateObjectId(), approveLeadById);
router.post('/:id/reject', authorize('Admin', 'Sales Manager'), validateObjectId(), rejectLeadById);

export default router;
