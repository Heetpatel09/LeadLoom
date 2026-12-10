import mongoose from 'mongoose';
import Campaign, { CAMPAIGN_STATUSES } from '../models/Campaign.js';
import CampaignAccount from '../models/CampaignAccount.js';
import Contact from '../models/Contact.js';
import AppError from '../utils/AppError.js';
import Notification from '../models/Notification.js';
import {
  findCampaignAudienceCompanies,
  findEligibleCampaignCompanyIds
} from './companyService.js';
import { createNotification } from './notificationService.js';

const WRITABLE_FIELDS = [
  'name',
  'description',
  'targetIndustry',
  'targetLocation',
  'targetCompanySizes',
  'minimumIntentScore',
  'startDate',
  'endDate',
  'status',
  'targetEnquiryGoal'
];
const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const canManageCampaigns = (actor) => ['Admin', 'Marketing Manager'].includes(actor.role);

const assertCampaignManager = (actor) => {
  if (!canManageCampaigns(actor)) throw new AppError('You are not authorized to modify campaigns', 403);
};

const normalizeAudience = (criteria = {}) => {
  if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) {
    throw new AppError('Audience criteria must be an object', 400);
  }
  const targetIndustry = criteria.targetIndustry === undefined ? '' : String(criteria.targetIndustry).trim();
  const targetLocation = criteria.targetLocation === undefined ? '' : String(criteria.targetLocation).trim();
  const targetCompanySizes = criteria.targetCompanySizes === undefined ? [] : criteria.targetCompanySizes;
  const minimumIntentScore = criteria.minimumIntentScore === undefined
    ? 0
    : Number(criteria.minimumIntentScore);
  if (!Array.isArray(targetCompanySizes) || targetCompanySizes.some((size) => !['Small', 'Medium', 'Large'].includes(size))) {
    throw new AppError('targetCompanySizes must contain only Small, Medium, or Large', 400);
  }
  if (!Number.isFinite(minimumIntentScore) || minimumIntentScore < 0 || minimumIntentScore > 100) {
    throw new AppError('minimumIntentScore must be between 0 and 100', 400);
  }
  return {
    targetIndustry,
    targetLocation,
    targetCompanySizes: [...new Set(targetCompanySizes)],
    minimumIntentScore
  };
};

const validateCampaignFields = (payload, { create = false } = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Campaign payload must be an object', 400);
  }
  const clean = Object.fromEntries(Object.entries(payload).filter(([field]) => WRITABLE_FIELDS.includes(field)));
  if (create && !String(clean.name || '').trim()) throw new AppError('Campaign name is required', 400);
  if (Object.hasOwn(clean, 'name') && !String(clean.name).trim()) throw new AppError('Campaign name is required', 400);
  if (Object.hasOwn(clean, 'status') && !CAMPAIGN_STATUSES.includes(clean.status)) {
    throw new AppError('Invalid campaign status', 400);
  }
  if (Object.hasOwn(clean, 'targetCompanySizes')) {
    clean.targetCompanySizes = normalizeAudience({ targetCompanySizes: clean.targetCompanySizes }).targetCompanySizes;
  }
  if (Object.hasOwn(clean, 'minimumIntentScore')) {
    clean.minimumIntentScore = Number(clean.minimumIntentScore);
    if (!Number.isFinite(clean.minimumIntentScore) || clean.minimumIntentScore < 0 || clean.minimumIntentScore > 100) {
      throw new AppError('minimumIntentScore must be between 0 and 100', 400);
    }
  }
  if (Object.hasOwn(clean, 'targetEnquiryGoal')) {
    clean.targetEnquiryGoal = Number(clean.targetEnquiryGoal);
    if (!Number.isFinite(clean.targetEnquiryGoal) || clean.targetEnquiryGoal < 0) {
      throw new AppError('targetEnquiryGoal must be a non-negative number', 400);
    }
  }
  for (const field of ['description', 'targetIndustry', 'targetLocation']) {
    if (Object.hasOwn(clean, field)) clean[field] = String(clean[field] ?? '').trim();
  }
  const currentStart = Object.hasOwn(clean, 'startDate') ? clean.startDate : undefined;
  const currentEnd = Object.hasOwn(clean, 'endDate') ? clean.endDate : undefined;
  if (currentStart !== undefined && currentStart !== null && Number.isNaN(new Date(currentStart).getTime())) {
    throw new AppError('Invalid campaign startDate', 400);
  }
  if (currentEnd !== undefined && currentEnd !== null && Number.isNaN(new Date(currentEnd).getTime())) {
    throw new AppError('Invalid campaign endDate', 400);
  }
  if (Object.hasOwn(clean, 'startDate') && clean.startDate) clean.startDate = new Date(clean.startDate);
  if (Object.hasOwn(clean, 'endDate') && clean.endDate) clean.endDate = new Date(clean.endDate);
  const startDate = clean.startDate === undefined ? null : clean.startDate;
  const endDate = clean.endDate === undefined ? null : clean.endDate;
  if (startDate && endDate && startDate > endDate) throw new AppError('startDate cannot be after endDate', 400);
  return clean;
};

const visibleCampaignAccountIds = async (actor) => findEligibleCampaignCompanyIds(actor);

const assertCampaignVisible = async (actor, campaignId) => {
  if (canManageCampaigns(actor)) return;
  const companyIds = await visibleCampaignAccountIds(actor);
  const association = await CampaignAccount.exists({ campaignId, companyId: { $in: companyIds } });
  if (!association) throw new AppError('You cannot access this campaign', 403);
};

export const listCampaigns = async (actor, query = {}) => {
  const filter = {};
  if (query.search !== undefined && typeof query.search !== 'string') {
    throw new AppError('search must be a string', 400);
  }
  if (query.status && query.status !== 'All') {
    if (!CAMPAIGN_STATUSES.includes(query.status)) throw new AppError('Invalid campaign status', 400);
    filter.status = query.status;
  }
  if (query.isArchived !== undefined) {
    if (!['true', 'false'].includes(query.isArchived)) throw new AppError('isArchived must be true or false', 400);
    filter.isArchived = query.isArchived === 'true';
  } else {
    filter.isArchived = false;
  }
  if (query.search?.trim()) filter.name = new RegExp(escapeRegex(query.search.trim()), 'i');

  if (!canManageCampaigns(actor)) {
    const companyIds = await visibleCampaignAccountIds(actor);
    const campaignIds = await CampaignAccount.distinct('campaignId', {
      companyId: { $in: companyIds }
    });
    filter._id = { $in: campaignIds };
  }
  return Campaign.find(filter).populate('createdBy', 'name role').sort({ updatedAt: -1, _id: 1 }).lean();
};

export const createCampaign = async (actor, payload) => {
  assertCampaignManager(actor);
  const clean = validateCampaignFields(payload, { create: true });
  return Campaign.create({ ...clean, createdBy: actor._id });
};

export const getCampaign = async (actor, campaignId) => {
  if (!isObjectId(campaignId)) throw new AppError('Invalid campaign identifier', 400);
  const campaign = await Campaign.findById(campaignId).populate('createdBy', 'name role');
  if (!campaign) throw new AppError('Campaign not found', 404);
  await assertCampaignVisible(actor, campaign._id);
  return campaign;
};

export const updateCampaign = async (actor, campaignId, payload) => {
  assertCampaignManager(actor);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  if (campaign.isArchived) throw new AppError('Archived campaigns cannot be changed', 409);
  const clean = validateCampaignFields(payload);
  if (!Object.keys(clean).length) throw new AppError('No valid campaign fields were provided', 400);
  const startDate = clean.startDate === undefined ? campaign.startDate : clean.startDate;
  const endDate = clean.endDate === undefined ? campaign.endDate : clean.endDate;
  if (startDate && endDate && startDate > endDate) throw new AppError('startDate cannot be after endDate', 400);
  Object.assign(campaign, clean);
  await campaign.save();
  return campaign.populate('createdBy', 'name role');
};

export const updateCampaignStatus = async (actor, campaignId, status) => {
  if (!CAMPAIGN_STATUSES.includes(status)) throw new AppError('Invalid campaign status', 400);
  return updateCampaign(actor, campaignId, { status });
};

export const setCampaignArchived = async (actor, campaignId, isArchived) => {
  assertCampaignManager(actor);
  if (typeof isArchived !== 'boolean') throw new AppError('isArchived must be a boolean', 400);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  campaign.isArchived = isArchived;
  await campaign.save();
  return campaign;
};

export const deleteCampaign = async (actor, campaignId) => {
  assertCampaignManager(actor);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  if (!campaign.isArchived) throw new AppError('Archive the campaign before deletion', 409);
  await CampaignAccount.deleteMany({ campaignId: campaign._id });
  await Campaign.deleteOne({ _id: campaign._id });
};

const metricsForAccounts = async (accounts) => {
  const companyIds = accounts.map((account) => account.companyId._id);
  const contactCounts = companyIds.length
    ? await Contact.aggregate([
      { $match: { companyId: { $in: companyIds } } },
      { $group: { _id: '$companyId', count: { $sum: 1 } } }
    ])
    : [];
  const contactsByCompany = new Map(contactCounts.map(({ _id, count }) => [_id.toString(), count]));
  const associatedAccounts = accounts.map((account) => {
    const item = account.toObject();
    item.contactsTargeted = contactsByCompany.get(account.companyId._id.toString()) || 0;
    return item;
  });
  const enquiriesCount = accounts.reduce((total, account) => total + account.enquiriesCount, 0);
  const convertedLeadsCount = accounts.reduce((total, account) => total + account.convertedLeadsCount, 0);
  return {
    accounts: associatedAccounts,
    metrics: {
      totalTargetedCompanies: accounts.length,
      totalContactsTargeted: contactCounts.reduce((total, item) => total + item.count, 0),
      enquiriesCount,
      convertedLeadsCount,
      conversionRate: enquiriesCount ? (convertedLeadsCount / enquiriesCount) * 100 : 0
    }
  };
};

const visibleAccountsForCampaign = async (actor, campaignId) => {
  const companyIds = await visibleCampaignAccountIds(actor);
  if (!companyIds.length) return [];
  return CampaignAccount.find({ campaignId, companyId: { $in: companyIds } })
    .populate('companyId', 'name industry location companySize intentScore')
    .sort({ addedAt: -1, _id: 1 });
};

export const getCampaignDetails = async (actor, campaignId) => {
  const campaign = await getCampaign(actor, campaignId);
  const accounts = await visibleAccountsForCampaign(actor, campaign._id);
  const { accounts: associatedAccounts, metrics } = await metricsForAccounts(accounts);
  return { campaign, associatedAccounts, metrics };
};

export const getCampaignAudience = async (actor, campaignId, query = {}) => {
  const campaign = await getCampaign(actor, campaignId);
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const audience = normalizeAudience(campaign);
  const result = await findCampaignAudienceCompanies(actor, audience, { page, limit });
  const selectedIds = await CampaignAccount.distinct('companyId', { campaignId: campaign._id });
  return {
    ...result,
    companies: result.companies.map((company) => ({
      ...company,
      alreadySelected: selectedIds.some((id) => equalsId(id, company._id))
    }))
  };
};

export const addCampaignAccounts = async (actor, campaignId, payload = {}) => {
  assertCampaignManager(actor);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  if (campaign.isArchived) throw new AppError('Archived campaigns cannot be changed', 409);
  let companyIds;
  if (payload.allMatching === true) {
    if (payload.companyIds !== undefined) throw new AppError('Use either companyIds or allMatching', 400);
    const audience = normalizeAudience(campaign);
    const result = await findCampaignAudienceCompanies(actor, audience, { all: true });
    companyIds = result.companies.map((company) => company._id);
  } else {
    if (!Array.isArray(payload.companyIds) || payload.companyIds.length === 0) {
      throw new AppError('companyIds must contain at least one company identifier', 400);
    }
    if (payload.companyIds.some((id) => !isObjectId(id))) throw new AppError('Invalid company identifier', 400);
    companyIds = [...new Map(payload.companyIds.map((id) => [id.toString(), new mongoose.Types.ObjectId(id)])).values()];
    const eligibleIds = await findEligibleCampaignCompanyIds(actor, companyIds);
    if (eligibleIds.length !== companyIds.length) {
      throw new AppError('Companies must exist, be non-archived, and be within your permitted scope', 400);
    }
  }
  if (!companyIds.length) return { added: 0, alreadyPresent: 0, matched: 0 };

  let writeResult;
  try {
    writeResult = await CampaignAccount.bulkWrite(companyIds.map((companyId) => ({
      updateOne: {
        filter: { campaignId: campaign._id, companyId },
        update: { $setOnInsert: { campaignId: campaign._id, companyId } },
        upsert: true
      }
    })), { ordered: false });
  } catch (error) {
    const writeErrors = error.writeErrors || error.result?.getWriteErrors?.() || [];
    if (!writeErrors.length || writeErrors.some((writeError) => writeError.code !== 11000)) throw error;
    writeResult = error.result;
  }
  const added = writeResult?.upsertedCount || 0;
  return { added, alreadyPresent: Math.max(0, companyIds.length - added), matched: companyIds.length };
};

export const removeCampaignAccount = async (actor, campaignId, companyId) => {
  assertCampaignManager(actor);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  if (campaign.isArchived) throw new AppError('Archived campaigns cannot be changed', 409);
  if (!isObjectId(companyId)) throw new AppError('Invalid company identifier', 400);
  const result = await CampaignAccount.deleteOne({ campaignId: campaign._id, companyId });
  if (!result.deletedCount) throw new AppError('Campaign account not found', 404);
};

export const updateCampaignAccountMetrics = async (actor, campaignId, companyId, payload = {}) => {
  assertCampaignManager(actor);
  if (!isObjectId(companyId)) throw new AppError('Invalid company identifier', 400);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Campaign account metrics must be an object', 400);
  }
  const allowed = ['enquiriesCount', 'convertedLeadsCount'];
  const updates = Object.fromEntries(Object.entries(payload).filter(([field]) => allowed.includes(field)));
  if (!Object.keys(updates).length || Object.keys(updates).length !== Object.keys(payload).length) {
    throw new AppError('Provide enquiriesCount and/or convertedLeadsCount only', 400);
  }
  for (const [field, rawValue] of Object.entries(updates)) {
    const value = Number(rawValue);
    if (!Number.isInteger(value) || value < 0) throw new AppError(`${field} must be a non-negative integer`, 400);
    updates[field] = value;
  }
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) throw new AppError('Campaign not found', 404);
  if (campaign.isArchived) throw new AppError('Archived campaigns cannot be changed', 409);
  const eligibleCompanyIds = await findEligibleCampaignCompanyIds(actor, [companyId]);
  if (!eligibleCompanyIds.length) {
    throw new AppError('Company must exist, be non-archived, and be within your permitted scope', 400);
  }
  const account = await CampaignAccount.findOne({ campaignId: campaign._id, companyId });
  if (!account) throw new AppError('Campaign account not found', 404);
  const [previousTotals] = await CampaignAccount.aggregate([
    { $match: { campaignId: campaign._id } },
    { $group: { _id: null, enquiriesCount: { $sum: '$enquiriesCount' } } }
  ]);
  const previousEnquiries = previousTotals?.enquiriesCount || 0;
  account.set(updates);
  if (account.convertedLeadsCount > account.enquiriesCount) {
    throw new AppError('convertedLeadsCount cannot exceed enquiriesCount', 400);
  }
  await account.save();
  const [currentTotals] = await CampaignAccount.aggregate([
    { $match: { campaignId: campaign._id } },
    { $group: { _id: null, enquiriesCount: { $sum: '$enquiriesCount' } } }
  ]);
  const currentEnquiries = currentTotals?.enquiriesCount || 0;
  if (previousEnquiries < campaign.targetEnquiryGoal && currentEnquiries >= campaign.targetEnquiryGoal) {
    const alreadyNotified = await Notification.exists({
      userId: campaign.createdBy,
      type: 'CAMPAIGN_TARGET_REACHED',
      entityType: 'Campaign',
      entityId: campaign._id
    });
    if (!alreadyNotified) {
      await createNotification({
        userId: campaign.createdBy,
        type: 'CAMPAIGN_TARGET_REACHED',
        title: 'Campaign enquiry goal reached',
        message: `"${campaign.name}" reached its target of ${campaign.targetEnquiryGoal} enquiries.`,
        entityType: 'Campaign',
        entityId: campaign._id
      });
    }
  }
  return account;
};
