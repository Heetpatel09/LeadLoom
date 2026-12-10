import asyncHandler from '../utils/asyncHandler.js';
import {
  addCampaignAccounts,
  createCampaign,
  deleteCampaign,
  getCampaign,
  getCampaignAudience,
  getCampaignDetails,
  listCampaigns,
  removeCampaignAccount,
  setCampaignArchived,
  updateCampaign,
  updateCampaignAccountMetrics,
  updateCampaignStatus
} from '../services/campaignService.js';

export const getCampaigns = asyncHandler(async (req, res) => {
  res.json({ campaigns: await listCampaigns(req.user, req.query) });
});
export const addCampaign = asyncHandler(async (req, res) => {
  res.status(201).json({ campaign: await createCampaign(req.user, req.body) });
});
export const getCampaignById = asyncHandler(async (req, res) => {
  res.json(await getCampaignDetails(req.user, req.params.id));
});
export const patchCampaign = asyncHandler(async (req, res) => {
  res.json({ campaign: await updateCampaign(req.user, req.params.id, req.body) });
});
export const patchCampaignStatus = asyncHandler(async (req, res) => {
  res.json({ campaign: await updateCampaignStatus(req.user, req.params.id, req.body.status) });
});
export const patchCampaignArchive = asyncHandler(async (req, res) => {
  res.json({ campaign: await setCampaignArchived(req.user, req.params.id, req.body?.isArchived) });
});
export const removeCampaign = asyncHandler(async (req, res) => {
  await deleteCampaign(req.user, req.params.id);
  res.status(204).send();
});
export const getAudienceCandidates = asyncHandler(async (req, res) => {
  res.json(await getCampaignAudience(req.user, req.params.id, req.query));
});
export const addCampaignAudience = asyncHandler(async (req, res) => {
  res.status(201).json(await addCampaignAccounts(req.user, req.params.id, req.body));
});
export const patchCampaignAccount = asyncHandler(async (req, res) => {
  res.json({ account: await updateCampaignAccountMetrics(req.user, req.params.id, req.params.companyId, req.body) });
});
export const removeCampaignAccountById = asyncHandler(async (req, res) => {
  await removeCampaignAccount(req.user, req.params.id, req.params.companyId);
  res.status(204).send();
});
