import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { getLeadAssignmentRequests, acceptLeadAssignmentRequest, rejectLeadAssignmentRequest } from '../controllers/leadAssignmentController.js';

const router = Router();
router.use(protect, authorize('Admin', 'Sales Manager'));
router.get('/', getLeadAssignmentRequests);
router.post('/:id/accept', validateObjectId(), acceptLeadAssignmentRequest);
router.post('/:id/reject', validateObjectId(), rejectLeadAssignmentRequest);

export default router;
