import mongoose from 'mongoose';
import { Router } from 'express';
import { authorize, protect } from '../middleware/authMiddleware.js';
import AppError from '../utils/AppError.js';
import {
  addCampaign,
  addCampaignAudience,
  getAudienceCandidates,
  getCampaignById,
  getCampaigns,
  patchCampaign,
  patchCampaignAccount,
  patchCampaignArchive,
  patchCampaignStatus,
  removeCampaign,
  removeCampaignAccountById
} from '../controllers/campaignController.js';

const router = Router();
const validateId = (param, label) => (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params[param])) return next(new AppError(`Invalid ${label} identifier`, 400));
  next();
};
const validateCampaignId = validateId('id', 'campaign');
const validateCompanyId = validateId('companyId', 'company');
const managers = authorize('Admin', 'Marketing Manager');
const readers = authorize('Admin', 'Marketing Manager', 'Sales Manager', 'Sales Representative');

router.use(protect);
router.route('/')
  .get(readers, getCampaigns)
  .post(managers, addCampaign);
router.get('/:id/audience', managers, validateCampaignId, getAudienceCandidates);
router.post('/:id/accounts', managers, validateCampaignId, addCampaignAudience);
router.patch('/:id/accounts/:companyId', managers, validateCampaignId, validateCompanyId, patchCampaignAccount);
router.delete('/:id/accounts/:companyId', managers, validateCampaignId, validateCompanyId, removeCampaignAccountById);
router.patch('/:id/status', managers, validateCampaignId, patchCampaignStatus);
router.patch('/:id/archive', managers, validateCampaignId, patchCampaignArchive);
router.route('/:id')
  .get(readers, validateCampaignId, getCampaignById)
  .patch(managers, validateCampaignId, patchCampaign)
  .delete(managers, validateCampaignId, removeCampaign);

export default router;
