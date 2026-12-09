import mongoose from 'mongoose';
import Company from '../models/Company.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();

const assertValidAssignment = async (assignedTo) => {
  if (assignedTo === undefined || assignedTo === null || assignedTo === '') return null;
  if (!isObjectId(assignedTo)) throw new AppError('Invalid assignee identifier', 400);
  const assignee = await User.findById(assignedTo);
  if (!assignee || !assignee.isActive) throw new AppError('Assignee must be an active user', 400);
  if (!['Sales Representative', 'Sales Manager', 'Admin'].includes(assignee.role)) {
    throw new AppError('Company can only be assigned to sales personnel', 400);
  }
  return assignee._id;
};

const cleanCompanyPayload = (payload) => {
  const allowed = ['name', 'website', 'industry', 'location', 'employeeCount', 'annualRevenue', 'companySize', 'status', 'intentScore', 'assignedTo'];
  return Object.fromEntries(Object.entries(payload).filter(([key]) => allowed.includes(key)));
};

export const createCompany = async (actor, payload) => {
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to create companies', 403);
  const clean = cleanCompanyPayload(payload);
  if (!String(clean.name || '').trim()) throw new AppError('Company name is required', 400);
  if (!String(clean.industry || '').trim()) throw new AppError('Industry is required', 400);
  if (!String(clean.location || '').trim()) throw new AppError('Location is required', 400);
  clean.assignedTo = await assertValidAssignment(clean.assignedTo);
  return Company.create(clean);
};

const roleQuery = (actor, query) => {
  if (actor.role === 'Sales Representative') {
    return { assignedTo: actor._id, isArchived: false };
  }
  if (actor.role === 'Marketing Manager') {
    return { isArchived: false };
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
      _sortMissing: {
        $cond: [{ $in: [`$${sortField}`, [null, undefined]] }, 1, 0]
      }
    }
  });
  pipeline.push({ $sort: { _sortMissing: 1, _sortValue: sortDirection, _id: 1 } });
  pipeline.push({ $facet: {
    items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
    count: [{ $count: 'total' }]
  } });

  const [result] = await Company.aggregate(pipeline);
  const items = result.items || [];
  await Company.populate(items, { path: 'assignedTo', select: 'name email role' });
  const total = result.count[0]?.total || 0;
  return { companies: items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getCompany = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  const company = await Company.findById(id).populate('assignedTo', 'name email role');
  if (!company) throw new AppError('Company not found', 404);
  if (actor.role === 'Marketing Manager' && company.isArchived) throw new AppError('You cannot access archived companies', 403);
  if (actor.role === 'Sales Representative' && (company.isArchived || !equalsId(company.assignedTo?._id, actor._id))) {
    throw new AppError('You can only access assigned non-archived companies', 403);
  }
  if (actor.role === 'Sales Manager' && company.isArchived) return company;
  if (actor.role === 'Sales Manager') return company;
  return company;
};

const assertMutable = (actor, company) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only company access', 403);
  if (actor.role === 'Sales Representative') {
    if (company.isArchived || !equalsId(company.assignedTo?._id, actor._id)) throw new AppError('You can only modify assigned non-archived companies', 403);
  }
  if (actor.role === 'Sales Manager' && company.isArchived) throw new AppError('Archived companies are read-only unless an administrator approves deletion', 403);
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
  if (clean.assignedTo !== undefined) {
    if (actor.role === 'Sales Representative') throw new AppError('Sales Representatives cannot reassign companies', 403);
    clean.assignedTo = await assertValidAssignment(clean.assignedTo);
  }
  Object.assign(company, clean);
  return company.save();
};

export const setArchived = async (actor, id, isArchived) => {
  if (!isObjectId(id)) throw new AppError('Invalid company identifier', 400);
  if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('You are not authorized to archive companies', 403);
  const company = await Company.findById(id);
  if (!company) throw new AppError('Company not found', 404);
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
  if (!company.isArchived) throw new AppError('Only archived companies can be requested for deletion', 400);
  if (actor.role === 'Sales Manager' && company.deletionStatus === 'Pending Deletion') throw new AppError('Deletion request is already pending', 409);
  company.deletionRequested = true;
  company.deletionStatus = 'Pending Deletion';
  company.deletionRequestedBy = actor._id;
  company.deletionRequestedAt = new Date();
  return company.save();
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
