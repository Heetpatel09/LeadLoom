import mongoose from 'mongoose';
import Company, { INTENT_TIERS } from '../models/Company.js';
import User from '../models/User.js';
import Contact from '../models/Contact.js';
import AppError from '../utils/AppError.js';
import { notifyAdminsCompanyReview } from './notificationService.js';

const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();

const assertValidManager = async (managerId) => {
  if (managerId === undefined || managerId === null || managerId === '') return null;
  if (!isObjectId(managerId)) throw new AppError('Invalid Sales Manager identifier', 400);
  const manager = await User.findById(managerId);
  if (!manager || !manager.isActive || manager.role !== 'Sales Manager') {
    throw new AppError('Managing user must be an active Sales Manager', 400);
  }
  return manager._id;
};

const assertValidRepresentative = async (assignedTo, managerId) => {
  if (assignedTo === undefined || assignedTo === null || assignedTo === '') return null;
  if (!isObjectId(assignedTo)) throw new AppError('Invalid Sales Representative identifier', 400);
  const representative = await User.findById(assignedTo);
  if (!representative || !representative.isActive || representative.role !== 'Sales Representative') {
    throw new AppError('Assignee must be an active Sales Representative', 400);
  }
  if (!equalsId(representative.managerId, managerId)) {
    throw new AppError('Sales Representative must report to the managing Sales Manager', 400);
  }
  return representative._id;
};

const cleanCompanyPayload = (payload) => {
  const allowed = ['name', 'website', 'industry', 'location', 'employeeCount', 'annualRevenue', 'companySize', 'status', 'assignedManager', 'assignedTo'];
  return Object.fromEntries(Object.entries(payload).filter(([key]) => allowed.includes(key)));
};

export const createCompany = async (actor, payload) => {
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to create companies', 403);
  const initialContact = payload.initialContact;
  if (!initialContact || !String(initialContact.firstName || '').trim() || !String(initialContact.lastName || '').trim() || !String(initialContact.email || '').trim()) {
    throw new AppError('An initial contact with firstName, lastName, and email is required', 400);
  }
  const clean = cleanCompanyPayload(payload);
  if (!String(clean.name || '').trim()) throw new AppError('Company name is required', 400);
  if (!String(clean.industry || '').trim()) throw new AppError('Industry is required', 400);
  if (!String(clean.location || '').trim()) throw new AppError('Location is required', 400);
  if (actor.role === 'Admin') {
    if (Object.hasOwn(payload, 'assignedTo')) throw new AppError('Admins assign companies to Sales Managers; managers assign representatives', 403);
    clean.assignedManager = await assertValidManager(clean.assignedManager);
    clean.assignedTo = null;
  } else {
    if (payload.assignedManager !== undefined && !equalsId(payload.assignedManager, actor._id)) {
      throw new AppError('Sales Managers can manage only their own companies', 403);
    }
    clean.assignedManager = actor._id;
    clean.assignedTo = await assertValidRepresentative(clean.assignedTo, actor._id);
  }
  let company;
  let contact;
  try {
    company = await Company.create(clean);
    contact = await Contact.create({
      firstName: initialContact.firstName,
      lastName: initialContact.lastName,
      email: initialContact.email,
      phone: initialContact.phone || null,
      designation: initialContact.designation || null,
      companyId: company._id
    });
    if (actor.role === 'Sales Manager') await notifyAdminsCompanyReview(company);
  } catch (error) {
    if (contact?._id) await Contact.deleteOne({ _id: contact._id });
    if (company?._id) await Company.deleteOne({ _id: company._id });
    throw error;
  }
  return company;
};

export const createCompanyForVisitor = async (payload, contactPayload) => {
  const clean = cleanCompanyPayload(payload);
  if (!String(clean.name || '').trim() || !String(clean.industry || '').trim() || !String(clean.location || '').trim()) {
    throw new AppError('Company name, industry, and location are required', 400);
  }
  if (!contactPayload || !String(contactPayload.firstName || '').trim() || !String(contactPayload.lastName || '').trim() || !String(contactPayload.email || '').trim()) {
    throw new AppError('Contact firstName, lastName, and email are required', 400);
  }
  clean.assignedManager = null;
  clean.assignedTo = null;
  let company;
  try {
    company = await Company.create(clean);
    const contact = await Contact.create({
      firstName: contactPayload.firstName,
      lastName: contactPayload.lastName,
      email: contactPayload.email,
      phone: contactPayload.phone || null,
      designation: contactPayload.designation || null,
      companyId: company._id
    });
    return { company, contact };
  } catch (error) {
    if (company?._id) {
      await Contact.deleteMany({ companyId: company._id });
      await Company.deleteOne({ _id: company._id });
    }
    throw error;
  }
};

const roleQuery = (actor, query) => {
  if (actor.role === 'Sales Representative') {
    return { assignedTo: actor._id, isArchived: false };
  }
  if (actor.role === 'Marketing Manager') {
    return { isArchived: false };
  }
  if (actor.role === 'Sales Manager') {
    const match = { assignedManager: actor._id };
    if (query.isArchived === 'true') match.isArchived = true;
    else match.isArchived = false;
    return match;
  }
  if (query.isArchived === 'true') return { isArchived: true };
  if (query.isArchived === 'false') return { isArchived: false };
  return { isArchived: false };
};

export const listCompanies = async (actor, query) => {
  const match = roleQuery(actor, query);
  for (const field of ['industry', 'location', 'companySize', 'status']) {
    if (query[field]) match[field] = query[field];
  }
  if (query.companyId) {
    if (!isObjectId(query.companyId)) throw new AppError('Invalid company identifier', 400);
    match._id = new mongoose.Types.ObjectId(query.companyId);
  }
  if (query.intentTier) {
    if (!INTENT_TIERS.includes(query.intentTier)) throw new AppError('Invalid intent tier', 400);
    match.intentTier = query.intentTier;
  }
  if (query.search?.trim()) match.$text = { $search: query.search.trim() };

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const sortable = ['intentScore', 'annualRevenue', 'createdAt', 'name', 'employeeCount'];
  const sortField = sortable.includes(query.sort) ? query.sort : 'createdAt';
  const sortDirection = query.order === 'asc' ? 1 : -1;
  const pipeline = [{ $match: match }];
  pipeline.push({
    $addFields: {
      _sortValue: { $ifNull: [`$${sortField}`, null] },
      _sortNullOrder: {
        $switch: {
          branches: [
            { case: { $eq: [{ $type: `$${sortField}` }, 'null'] }, then: 1 },
            { case: { $eq: [{ $type: `$${sortField}` }, 'missing'] }, then: 2 }
          ],
          default: 0
        }
      }
    }
  });
  pipeline.push({ $sort: { _sortNullOrder: 1, _sortValue: sortDirection, _id: 1 } });
  pipeline.push({ $facet: {
    items: [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { intentScoredSessions: 0 } }],
    count: [{ $count: 'total' }]
  } });

  const [result] = await Company.aggregate(pipeline);
  const items = result.items || [];
  await Company.populate(items, [
    { path: 'assignedManager', select: 'name role managerId' },
    { path: 'assignedTo', select: 'name role managerId' }
  ]);
  const total = result.count[0]?.total || 0;
  return { companies: items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const campaignCompanyScope = (actor) => {
  if (['Admin', 'Marketing Manager'].includes(actor.role)) return { isArchived: false };
  if (actor.role === 'Sales Manager') return { assignedManager: actor._id, isArchived: false };
  if (actor.role === 'Sales Representative') return { assignedTo: actor._id, isArchived: false };
  throw new AppError('You are not authorized to view campaign companies', 403);
};

const campaignAudienceQuery = (actor, criteria = {}) => {
  const query = campaignCompanyScope(actor);
  if (criteria.targetIndustry) query.industry = new RegExp(`^${escapeRegex(criteria.targetIndustry)}$`, 'i');
  if (criteria.targetLocation) query.location = new RegExp(`^${escapeRegex(criteria.targetLocation)}$`, 'i');
  if (criteria.targetCompanySizes?.length) query.companySize = { $in: criteria.targetCompanySizes };
  query.intentScore = { $gte: criteria.minimumIntentScore ?? 0 };
  if (criteria.companyIds) query._id = { $in: criteria.companyIds };
  return query;
};

export const findCampaignAudienceCompanies = async (actor, criteria = {}, { page = 1, limit = 20, all = false } = {}) => {
  const query = campaignAudienceQuery(actor, criteria);
  const total = await Company.countDocuments(query);
  let candidatesQuery = Company.find(query).sort({ name: 1, _id: 1 });
  if (!all) candidatesQuery = candidatesQuery.skip((page - 1) * limit).limit(limit);
  const companies = await candidatesQuery.select('name industry location companySize intentScore').lean();
  return {
    companies,
    pagination: all ? null : { page, limit, total, totalPages: Math.ceil(total / limit) }
  };
};

export const findEligibleCampaignCompanyIds = async (actor, companyIds = null) => {
  const criteria = companyIds ? { companyIds } : {};
  return Company.find(campaignAudienceQuery(actor, criteria)).distinct('_id');
};

export const getCompany = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  const company = await Company.findById(id)
    .populate('assignedManager', 'name role managerId')
    .populate('assignedTo', 'name role managerId');
  if (!company) throw new AppError('Company not found', 404);
  if (actor.role === 'Marketing Manager' && company.isArchived) throw new AppError('You cannot access archived companies', 403);
  if (actor.role === 'Sales Representative' && (company.isArchived || !equalsId(company.assignedTo?._id, actor._id))) {
    throw new AppError('You can only access assigned non-archived companies', 403);
  }
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager?._id, actor._id)) {
    throw new AppError('You can only access companies managed by you', 403);
  }
  return company;
};

const assertMutable = (actor, company) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only company access', 403);
  if (actor.role === 'Sales Representative') {
    if (company.isArchived || !equalsId(company.assignedTo?._id, actor._id)) throw new AppError('You can only modify assigned non-archived companies', 403);
  }
  if (actor.role === 'Sales Manager') {
    if (!equalsId(company.assignedManager, actor._id)) throw new AppError('You can only manage companies assigned to you', 403);
    if (company.isArchived) throw new AppError('Archived companies are read-only unless an administrator approves deletion', 403);
  }
  if (company.deletionStatus === 'Pending Deletion' && actor.role !== 'Admin') {
    throw new AppError('Only an Admin can modify a company pending deletion', 403);
  }
};

export const updateCompany = async (actor, id, payload) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found', 404);
  assertMutable(actor, company);
  const clean = cleanCompanyPayload(payload);
  if (clean.name !== undefined && !String(clean.name).trim()) throw new AppError('Company name is required', 400);
  if (clean.industry !== undefined && !String(clean.industry).trim()) throw new AppError('Industry is required', 400);
  if (clean.location !== undefined && !String(clean.location).trim()) throw new AppError('Location is required', 400);
  if (actor.role === 'Admin' && Object.hasOwn(payload, 'assignedTo')) {
    throw new AppError('Admins assign companies to Sales Managers; managers assign representatives', 403);
  }
  if (actor.role === 'Sales Manager' && Object.hasOwn(payload, 'assignedManager')) {
    throw new AppError('Only Admins can assign a managing Sales Manager', 403);
  }
  if (clean.assignedManager !== undefined) {
    const previousManager = company.assignedManager;
    clean.assignedManager = await assertValidManager(clean.assignedManager);
    if (!equalsId(previousManager, clean.assignedManager)) clean.assignedTo = null;
  }
  if (Object.hasOwn(payload, 'assignedTo')) {
    if (actor.role !== 'Sales Manager') throw new AppError('Only the managing Sales Manager can assign a Sales Representative', 403);
    clean.assignedTo = await assertValidRepresentative(clean.assignedTo, company.assignedManager);
  }
  Object.assign(company, clean);
  await company.save();
  return company.populate([
    { path: 'assignedManager', select: 'name role managerId' },
    { path: 'assignedTo', select: 'name role managerId' }
  ]);
};

export const setArchived = async (actor, id, isArchived) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to archive companies', 403);
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found', 404);
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager, actor._id)) throw new AppError('You can only manage companies assigned to you', 403);
  if (company.deletionStatus === 'Pending Deletion' && actor.role !== 'Admin') throw new AppError('Only an Admin can modify a company pending deletion', 403);
  company.isArchived = Boolean(isArchived);
  if (!company.isArchived) {
    company.deletionRequested = false;
    company.deletionStatus = 'None';
    company.deletionRequestedBy = null;
    company.deletionRequestedAt = null;
  }
  return company.save();
};

export const requestDeletion = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to request deletion', 403);
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found', 404);
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager, actor._id)) throw new AppError('You can only manage companies assigned to you', 403);
  if (!company.isArchived) throw new AppError('Only archived companies can be requested for deletion', 400);
  if (actor.role === 'Sales Manager' && company.deletionStatus === 'Pending Deletion') throw new AppError('Deletion request is already pending', 409);
  company.deletionRequested = true;
  company.deletionStatus = 'Pending Deletion';
  company.deletionRequestedBy = actor._id;
  company.deletionRequestedAt = new Date();
  return company.save();
};

export const getAssignmentOptions = async (actor) => {
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to view assignment options', 403);
  const isAdmin = actor.role === 'Admin';
  const userQuery = isAdmin
    ? { role: 'Sales Manager', isActive: true }
    : { role: 'Sales Representative', managerId: actor._id, isActive: true };
  const assignmentField = isAdmin ? 'assignedManager' : 'assignedTo';
  const [users, counts] = await Promise.all([
    User.find(userQuery).select('name role managerId').sort({ name: 1 }),
    Company.aggregate([
      { $match: { [assignmentField]: { $ne: null } } },
      { $group: { _id: `$${assignmentField}`, assignedCount: { $sum: 1 } } }
    ])
  ]);
  const countByUserId = new Map(counts.map(({ _id, assignedCount }) => [_id.toString(), assignedCount]));
  return users.map((user) => ({
    id: user._id.toString(),
    name: user.name,
    role: user.role,
    managerId: user.managerId?.toString() || null,
    assignedCount: countByUserId.get(user._id.toString()) || 0
  }));
};

export const dependentReferences = async (companyId) => {
  const dependencies = [];
  for (const modelName of mongoose.modelNames()) {
    const model = mongoose.model(modelName);
    for (const [path, schemaType] of Object.entries(model.schema.paths)) {
      if (schemaType.options?.ref === 'Company') {
        const count = await model.countDocuments({ [path]: companyId });
        if (count) dependencies.push({ model: modelName, field: path, count });
      }
    }
  }
  return dependencies;
};

export const deleteCompany = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  if (actor.role !== 'Admin') throw new AppError('Only Admins can hard-delete companies', 403);
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found', 404);
  if (!company.isArchived) throw new AppError('Archive the company before hard deletion', 400);
  const dependencies = await dependentReferences(company._id);
  if (dependencies.length) throw new AppError('Linked records must be reassigned or cleared before deletion', 409);
  await Company.deleteOne({ _id: company._id });
  return company;
};
