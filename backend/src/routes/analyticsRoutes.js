import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { getDashboard } from '../controllers/analyticsController.js';

const router = Router();

router.use(protect, authorize('Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'));
router.get('/dashboard', getDashboard);

export default router;
