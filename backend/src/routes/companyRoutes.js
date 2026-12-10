import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validateObjectId } from '../middleware/validationMiddleware.js';
import { getCompanies, getCompanyIntentScore, getCompanyAssignmentOptions, addCompany, getCompanyById, patchCompany, archiveCompany, restoreCompany, applyDeletionRequest, removeCompany } from '../controllers/companyController.js';

const router = Router();
router.use(protect);
router.route('/').get(authorize('Admin', 'Sales Manager', 'Marketing Manager', 'Sales Representative'), getCompanies)
  .post(authorize('Admin', 'Sales Manager'), addCompany);
router.get('/assignment-options', authorize('Admin', 'Sales Manager'), getCompanyAssignmentOptions);
router.get('/:id/intent', authorize('Admin', 'Sales Manager', 'Marketing Manager', 'Sales Representative'), validateObjectId(), getCompanyIntentScore);
router.route('/:id').get(authorize('Admin', 'Sales Manager', 'Marketing Manager', 'Sales Representative'), validateObjectId(), getCompanyById)
  .patch(authorize('Admin', 'Sales Manager', 'Marketing Manager', 'Sales Representative'), validateObjectId(), patchCompany)
  .put(authorize('Admin', 'Sales Manager', 'Marketing Manager', 'Sales Representative'), validateObjectId(), patchCompany)
  .delete(authorize('Admin'), validateObjectId(), removeCompany);
router.patch('/:id/archive', authorize('Admin', 'Sales Manager'), validateObjectId(), archiveCompany);
router.patch('/:id/restore', authorize('Admin'), validateObjectId(), restoreCompany);
router.patch('/:id/deletion-request', authorize('Admin', 'Sales Manager'), validateObjectId(), applyDeletionRequest);

export default router;
