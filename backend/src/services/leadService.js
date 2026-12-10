import mongoose from 'mongoose';
import Lead, { LEAD_STAGES } from '../models/Lead.js';
import Contact from '../models/Contact.js';
import Company from '../models/Company.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { createCompany } from './companyService.js';
import { createNotification } from './notificationService.js';

const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();

const assertCompanyAccess = async (actor, companyId) => {
  if (!isObjectId(companyId)) throw new AppError('Invalid company identifier', 400);
  const company = await Company.findById(companyId);
  if (!company) throw new AppError('Company not found', 404);
  if (company.isArchived) throw new AppError('Archived companies cannot be used for lead creation', 403);
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager, actor._id)) {
    throw new AppError('You can only use companies managed by you', 403);
  }
  if (actor.role === 'Sales Representative' && !equalsId(company.assignedTo, actor._id)) {
    throw new AppError('You can only use assigned non-archived companies', 403);
  }
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only lead access', 403);
  return company;
};

const visibleCompanyIds = async (actor) => {
  if (actor.role === 'Admin') return null;
  if (actor.role === 'Sales Manager') return Company.find({ assignedManager: actor._id, isArchived: false }).distinct('_id');
  if (actor.role === 'Sales Representative') return Company.find({ assignedTo: actor._id, isArchived: false }).distinct('_id');
  return Company.find({ isArchived: false }).distinct('_id');
};

const assertLeadAccess = async (actor, lead) => {
  if (actor.role === 'Admin') return;
  if (actor.role === 'Marketing Manager') {
    if (lead.approvalStatus !== 'Approved') throw new AppError('Marketing Managers can only access approved leads', 403);
    return;
  }
  if (actor.role === 'Sales Representative' && equalsId(lead.assignedTo, actor._id)) return;
  if (actor.role === 'Sales Manager') {
    const company = await Company.findById(lead.companyId);
    if (company && equalsId(company.assignedManager, actor._id)) return;
  }
  throw new AppError('You cannot access this lead', 403);
};

export const listLeads = async (actor, query) => {
  if (query.view === 'pending') {
    if (actor.role === 'Marketing Manager') return { leads: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    const match = { approvalStatus: 'Pending' };
    if (actor.role === 'Sales Representative') match.assignedTo = actor._id;
    if (actor.role === 'Sales Manager') {
      const reps = await User.find({ role: 'Sales Representative', managerId: actor._id, isActive: true }).distinct('_id');
      match.assignedTo = { $in: reps };
    }
    return paginatedLeads(match, query);
  }

  const companyIds = await visibleCompanyIds(actor);
  const match = { approvalStatus: 'Approved' };
  if (companyIds !== null) match.companyId = { $in: companyIds };
  if (actor.role === 'Sales Representative') match.assignedTo = actor._id;
  if (query.stage) {
    if (!LEAD_STAGES.includes(query.stage)) throw new AppError('Invalid lead stage', 400);
    match.stage = query.stage;
  }
  if (query.companyId) {
    if (!isObjectId(query.companyId)) throw new AppError('Invalid company identifier', 400);
    match.companyId = new mongoose.Types.ObjectId(query.companyId);
  }
  if (query.assignedTo) {
    if (!isObjectId(query.assignedTo)) throw new AppError('Invalid Sales Representative identifier', 400);
    match.assignedTo = new mongoose.Types.ObjectId(query.assignedTo);
  }
  return paginatedLeads(match, query);
};

const paginatedLeads = async (match, query) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const [leads, total] = await Promise.all([
    Lead.find(match).populate('companyId', 'name industry location isArchived').populate('contactId', 'firstName lastName email').populate('assignedTo', 'name email role').populate('approvedBy', 'name role').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Lead.countDocuments(match)
  ]);
  return { leads, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const createLead = async (actor, payload) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot create leads', 403);
  if (!['Admin', 'Sales Manager', 'Sales Representative'].includes(actor.role)) throw new AppError('You are not authorized to create leads', 403);
  if (!String(payload.title || '').trim()) throw new AppError('Lead title is required', 400);

  let company;
  let createdInlineCompany = false;
  let inlineCompanyId;
  if (payload.newCompany) {
    if (!['Admin', 'Sales Manager'].includes(actor.role)) throw new AppError('Sales Representatives cannot create companies', 403);
    company = await createCompany(actor, payload.newCompany);
    createdInlineCompany = true;
    inlineCompanyId = company._id;
  } else {
    if (!payload.companyId) throw new AppError('companyId is required', 400);
    company = await assertCompanyAccess(actor, payload.companyId);
  }

  let contactId = payload.contactId || null;
  if (createdInlineCompany) {
    const initialContact = await Contact.findOne({ companyId: company._id }).sort({ createdAt: 1 });
    contactId = payload.contactId || initialContact?._id || null;
  }
  if (contactId) {
    if (!isObjectId(contactId)) throw new AppError('Invalid contact identifier', 400);
    const contact = await Contact.findById(contactId);
    if (!contact) throw new AppError('Contact not found', 404);
    if (!equalsId(contact.companyId, company._id)) throw new AppError('Contact must belong to the lead company', 400);
  }

  let assignedTo = payload.assignedTo || null;
  if (actor.role === 'Sales Representative') {
    assignedTo = actor._id;
  } else if (assignedTo) {
    if (!isObjectId(assignedTo)) throw new AppError('Invalid Sales Representative identifier', 400);
    const representative = await User.findById(assignedTo);
    if (!representative || !representative.isActive || representative.role !== 'Sales Representative') {
      throw new AppError('Assignee must be an active Sales Representative', 400);
    }
    if (actor.role === 'Sales Manager' && !equalsId(representative.managerId, actor._id)) {
      throw new AppError('Sales Managers can assign only their direct reports', 403);
    }
  }

  const approvalStatus = actor.role === 'Sales Representative' ? 'Pending' : 'Approved';
  let createdLead;
  try {
    createdLead = await Lead.create({
      title: payload.title,
      companyId: company._id,
      contactId,
      assignedTo,
      stage: payload.stage || 'New',
      estimatedValue: payload.estimatedValue ?? 0,
      followUpDate: payload.followUpDate || null,
      notes: [],
      approvalStatus,
      approvedBy: approvalStatus === 'Approved' ? (actor.role === 'Admin' ? actor._id : null) : null,
      approvedAt: approvalStatus === 'Approved' ? new Date() : null
    });
    if (assignedTo) {
      await createNotification({
        userId: assignedTo,
        type: 'LEAD_ASSIGNED',
        title: 'Lead assigned',
        message: `"${createdLead.title}" was assigned to you.`,
        entityType: 'Lead',
        entityId: createdLead._id
      });
    }
    return createdLead;
  } catch (error) {
    if (createdLead?._id) await Lead.deleteOne({ _id: createdLead._id });
    if (createdInlineCompany) {
      await Contact.deleteMany({ companyId: inlineCompanyId });
      await Company.deleteOne({ _id: inlineCompanyId });
    }
    throw error;
  }
};

export const createVisitorLead = async ({ companyId, contactId, title, notes }) => {
  return Lead.create({
    title,
    companyId,
    contactId,
    assignedTo: null,
    stage: 'New',
    estimatedValue: 0,
    notes: notes ? [{ text: String(notes).trim(), createdBy: null, createdAt: new Date() }] : [],
    approvalStatus: 'Approved'
  });
};

export const getLead = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  const lead = await Lead.findById(id);
  if (!lead) throw new AppError('Lead not found', 404);
  await assertLeadAccess(actor, lead);
  return lead.populate([
    { path: 'companyId', select: 'name industry location isArchived assignedManager' },
    { path: 'contactId', select: 'firstName lastName email' },
    { path: 'assignedTo', select: 'name email role' },
    { path: 'approvedBy', select: 'name role' }
  ]);
};

export const updateLead = async (actor, id, payload) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot update leads', 403);
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  const lead = await Lead.findById(id);
  if (!lead) throw new AppError('Lead not found', 404);
  await assertLeadAccess(actor, lead);
  if (lead.approvalStatus === 'Pending') throw new AppError('Pending leads must be approved before stage progression or updates', 400);
  const previousStage = lead.stage;
  const previousAssignee = lead.assignedTo?.toString() || null;

  if (Object.hasOwn(payload, 'title') && !String(payload.title).trim()) throw new AppError('Lead title is required', 400);
  if (Object.hasOwn(payload, 'stage') && !LEAD_STAGES.includes(payload.stage)) throw new AppError('Invalid lead stage', 400);
  if (Object.hasOwn(payload, 'estimatedValue') && Number(payload.estimatedValue) < 0) throw new AppError('estimatedValue cannot be negative', 400);
  if (Object.hasOwn(payload, 'companyId')) {
    await assertCompanyAccess(actor, payload.companyId);
    lead.companyId = payload.companyId;
  }
  if (Object.hasOwn(payload, 'contactId')) {
    if (payload.contactId && !isObjectId(payload.contactId)) throw new AppError('Invalid contact identifier', 400);
    if (payload.contactId) {
      const contact = await Contact.findById(payload.contactId);
      if (!contact) throw new AppError('Contact not found', 404);
      if (!equalsId(contact.companyId, lead.companyId)) throw new AppError('Contact must belong to the lead company', 400);
    }
    lead.contactId = payload.contactId || null;
  }
  if (Object.hasOwn(payload, 'assignedTo')) {
    if (payload.assignedTo) {
      if (!isObjectId(payload.assignedTo)) throw new AppError('Invalid Sales Representative identifier', 400);
      const representative = await User.findById(payload.assignedTo);
      if (!representative || !representative.isActive || representative.role !== 'Sales Representative') throw new AppError('Assignee must be an active Sales Representative', 400);
      if (actor.role === 'Sales Manager' && !equalsId(representative.managerId, actor._id)) throw new AppError('Sales Managers can assign only their direct reports', 403);
    }
    lead.assignedTo = payload.assignedTo || null;
  }
  for (const field of ['title', 'stage', 'estimatedValue', 'followUpDate']) {
    if (Object.hasOwn(payload, field)) lead[field] = payload[field] === '' ? null : payload[field];
  }
  if (Object.hasOwn(payload, 'stage')) {
    lead.convertedAt = payload.stage === 'Converted' ? (lead.convertedAt || new Date()) : null;
  }
  await lead.save();
  if (lead.assignedTo && previousAssignee !== lead.assignedTo.toString()) {
    await createNotification({
      userId: lead.assignedTo,
      type: 'LEAD_ASSIGNED',
      title: 'Lead assigned',
      message: `"${lead.title}" was assigned to you.`,
      entityType: 'Lead',
      entityId: lead._id
    });
  }
  if (lead.stage !== previousStage) {
    const company = await Company.findById(lead.companyId).select('assignedManager');
    await createNotification({
      userId: lead.assignedTo || company?.assignedManager || actor._id,
      type: 'LEAD_STATUS_CHANGED',
      title: 'Lead status changed',
      message: `"${lead.title}" moved to ${lead.stage}.`,
      entityType: 'Lead',
      entityId: lead._id
    });
  }
  return lead.populate([
    { path: 'companyId', select: 'name industry location isArchived' },
    { path: 'contactId', select: 'firstName lastName email' },
    { path: 'assignedTo', select: 'name email role' }
  ]);
};

export const addLeadNote = async (actor, id, text) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot add notes', 403);
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  if (!String(text || '').trim()) throw new AppError('Note text is required', 400);
  const lead = await Lead.findById(id);
  if (!lead) throw new AppError('Lead not found', 404);
  await assertLeadAccess(actor, lead);
  if (lead.approvalStatus === 'Pending') throw new AppError('Pending leads cannot be modified before approval', 400);
  lead.notes.push({ text: text.trim(), createdBy: actor._id, createdAt: new Date() });
  await lead.save();
  return lead;
};

export const approveLead = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  const lead = await Lead.findById(id).populate('assignedTo', 'name managerId');
  if (!lead) throw new AppError('Lead not found', 404);
  if (lead.approvalStatus !== 'Pending') throw new AppError('Only pending leads can be approved', 409);
  if (actor.role !== 'Admin' && !(actor.role === 'Sales Manager' && equalsId(lead.assignedTo?.managerId, actor._id))) {
    throw new AppError('Only the assigned representative manager or an Admin can approve this lead', 403);
  }
  lead.approvalStatus = 'Approved';
  lead.approvedBy = actor._id;
  lead.approvedAt = new Date();
  await lead.save();
  return lead;
};

export const rejectLead = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  const lead = await Lead.findById(id).populate('assignedTo', 'managerId');
  if (!lead) throw new AppError('Lead not found', 404);
  if (lead.approvalStatus !== 'Pending') throw new AppError('Only pending leads can be rejected', 409);
  if (actor.role !== 'Admin' && !(actor.role === 'Sales Manager' && equalsId(lead.assignedTo?.managerId, actor._id))) {
    throw new AppError('Only the assigned representative manager or an Admin can reject this lead', 403);
  }
  await Lead.deleteOne({ _id: lead._id });
};

export const deleteLead = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid lead identifier', 400);
  const lead = await Lead.findById(id);
  if (!lead) throw new AppError('Lead not found', 404);
  await assertLeadAccess(actor, lead);
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot delete leads', 403);
  await Lead.deleteOne({ _id: lead._id });
};
