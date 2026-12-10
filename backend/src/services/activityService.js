import mongoose from 'mongoose';
import Activity, { ACTIVITY_TYPES } from '../models/Activity.js';
import LeadAssignmentRequest from '../models/LeadAssignmentRequest.js';
import Notification from '../models/Notification.js';
import Company from '../models/Company.js';
import Contact from '../models/Contact.js';
import Lead from '../models/Lead.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { createCompanyForVisitor } from './companyService.js';
import { resolveVisitorContact } from './contactService.js';
import { createVisitorLead } from './leadService.js';

const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();

const getCooldownMs = () => {
  const minutes = Number(process.env.SCORE_COOLDOWN_MINUTES || 30);
  if (!Number.isFinite(minutes) || minutes < 0) throw new AppError('SCORE_COOLDOWN_MINUTES must be a non-negative number', 500);
  return minutes * 60 * 1000;
};

const validateActivityInput = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('Activity payload must be an object', 400);
  if (typeof payload.sessionId !== 'string' || !payload.sessionId.trim()) throw new AppError('sessionId is required', 400);
  if (String(payload.sessionId).length > 120) throw new AppError('sessionId is too long', 400);
  if (typeof payload.eventType !== 'string' || !ACTIVITY_TYPES.includes(payload.eventType)) throw new AppError('Invalid activity eventType', 400);
  if (typeof payload.visitedPage !== 'string' || !payload.visitedPage.trim()) throw new AppError('visitedPage is required', 400);
  if (String(payload.visitedPage).length > 300) throw new AppError('visitedPage is too long', 400);
  if (payload.visitorId !== undefined && payload.visitorId !== null && typeof payload.visitorId !== 'string') {
    throw new AppError('visitorId must be a string', 400);
  }
  if (payload.visitorId !== undefined && payload.visitorId !== null && String(payload.visitorId).length > 120) {
    throw new AppError('visitorId is too long', 400);
  }
  if (payload.metadata !== undefined && payload.metadata !== null &&
      (typeof payload.metadata !== 'object' || Array.isArray(payload.metadata))) {
    throw new AppError('metadata must be an object', 400);
  }
};

const assertActivityCompanyAccess = async (actor, companyId) => {
  if (!actor) {
    const company = await Company.findById(companyId);
    if (company?.isArchived) throw new AppError('Archived company activities cannot be submitted', 403);
    return;
  }
  if (actor.role === 'Admin') return;
  const company = await Company.findById(companyId);
  if (!company) throw new AppError('Company not found', 404);
  if (company.isArchived) throw new AppError('Archived company activities cannot be submitted', 403);
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager, actor._id)) {
    throw new AppError('You can only submit activities for companies managed by you', 403);
  }
  if (actor.role === 'Sales Representative' && !equalsId(company.assignedTo, actor._id)) {
    throw new AppError('You can only submit activities for companies assigned to you', 403);
  }
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot submit activities', 403);
};

const createRepeatedActivityIfEligible = async ({ visitorId, sessionId, visitedPage, companyId }) => {
  if (!visitorId) return null;
  const previousSessionActivity = await Activity.findOne({
    visitorId,
    sessionId: { $ne: sessionId }
  }).sort({ timestamp: -1 });
  if (!previousSessionActivity) return null;

  const cooldownMs = getCooldownMs();
  const recentRepeated = await Activity.findOne({
    visitorId,
    eventType: 'Repeated Visit',
    timestamp: { $gte: new Date(Date.now() - cooldownMs) }
  }).sort({ timestamp: -1 });
  if (recentRepeated) return null;

  return Activity.create({
    companyId: companyId || previousSessionActivity.companyId || null,
    visitorId,
    sessionId,
    eventType: 'Repeated Visit',
    visitedPage,
    metadata: { inferredFromSessionId: previousSessionActivity.sessionId }
  });
};

export const recordActivity = async (actor, payload) => {
  validateActivityInput(payload);
  if (actor?.role === 'Marketing Manager') throw new AppError('Marketing Managers cannot submit activities', 403);
  let companyId = null;
  if (payload.companyId !== undefined && payload.companyId !== null && payload.companyId !== '') {
    if (!isObjectId(payload.companyId)) throw new AppError('Invalid company identifier', 400);
    const company = await Company.findById(payload.companyId);
    if (!company) throw new AppError('Company not found', 404);
    companyId = company._id;
    await assertActivityCompanyAccess(actor, companyId);
  }

  if (companyId) {
    const company = await Company.findById(companyId).select('+intentScoredSessions');
    if (company?.intentScoredSessions.includes(String(payload.sessionId).trim())) {
      throw new AppError('This activity session has already been finalized', 409);
    }
  }

  const cooldownStart = new Date(Date.now() - getCooldownMs());
  const duplicate = await Activity.findOne({
    companyId,
    sessionId: String(payload.sessionId).trim(),
    eventType: payload.eventType,
    visitedPage: String(payload.visitedPage).trim(),
    timestamp: { $gte: cooldownStart }
  });
  if (duplicate) return { activity: duplicate, repeatedVisit: null, duplicate: true };

  let repeatedVisit = null;
  if (payload.eventType !== 'Repeated Visit') {
    repeatedVisit = await createRepeatedActivityIfEligible({
      visitorId: payload.visitorId ? String(payload.visitorId).trim() : null,
      sessionId: String(payload.sessionId).trim(),
      visitedPage: String(payload.visitedPage).trim(),
      companyId
    });
  } else {
    repeatedVisit = await createRepeatedActivityIfEligible({
      visitorId: payload.visitorId ? String(payload.visitorId).trim() : null,
      sessionId: String(payload.sessionId).trim(),
      visitedPage: String(payload.visitedPage).trim(),
      companyId
    });
    if (!repeatedVisit) return { activity: null, repeatedVisit: null, duplicate: true };
    return { activity: repeatedVisit, repeatedVisit, duplicate: false };
  }

  const activity = await Activity.create({
    companyId,
    visitorId: payload.visitorId ? String(payload.visitorId).trim() : null,
    sessionId: String(payload.sessionId).trim(),
    eventType: payload.eventType,
    visitedPage: String(payload.visitedPage).trim(),
    metadata: payload.metadata || null
  });
  return { activity, repeatedVisit, duplicate: false };
};

const getActivityMatch = async (actor, query) => {
  const match = {};
  if (actor.role === 'Sales Representative') {
    const companyIds = await Company.find({ assignedTo: actor._id, isArchived: false }).distinct('_id');
    match.companyId = { $in: companyIds };
  } else if (actor.role === 'Sales Manager') {
    const companyMatch = { assignedManager: actor._id, isArchived: query.isArchived === 'true' };
    const companyIds = await Company.find(companyMatch).distinct('_id');
    match.companyId = { $in: companyIds };
  } else if (actor.role === 'Marketing Manager') {
    const companyIds = await Company.find({ isArchived: false }).distinct('_id');
    match.companyId = { $in: companyIds };
  } else if (query.isArchived === 'true') {
    const companyIds = await Company.find({ isArchived: true }).distinct('_id');
    match.companyId = { $in: companyIds };
  }

  if (query.companyId) {
    if (!isObjectId(query.companyId)) throw new AppError('Invalid company identifier', 400);
    const requestedCompanyId = new mongoose.Types.ObjectId(query.companyId);
    if (match.companyId?.$in && !match.companyId.$in.some((id) => equalsId(id, requestedCompanyId))) {
      return { _id: null };
    }
    match.companyId = requestedCompanyId;
  }
  for (const field of ['visitorId', 'sessionId', 'eventType']) {
    if (query[field]) {
      if (field === 'eventType' && !ACTIVITY_TYPES.includes(query[field])) throw new AppError('Invalid activity eventType', 400);
      match[field] = query[field];
    }
  }
  if (query.from || query.to) {
    match.timestamp = {};
    if (query.from) {
      const from = new Date(query.from);
      if (Number.isNaN(from.valueOf())) throw new AppError('Invalid from date', 400);
      match.timestamp.$gte = from;
    }
    if (query.to) {
      const to = new Date(query.to);
      if (Number.isNaN(to.valueOf())) throw new AppError('Invalid to date', 400);
      match.timestamp.$lte = to;
    }
  }
  return match;
};

export const listActivities = async (actor, query) => {
  const match = await getActivityMatch(actor, query);
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 30));
  const [activities, total] = await Promise.all([
    Activity.find(match).populate('companyId', 'name isArchived assignedManager assignedTo').sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit),
    Activity.countDocuments(match)
  ]);
  return { activities, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const normalizeWebsiteHost = (website) => {
  if (!String(website || '').trim()) return null;
  let url;
  try { url = new URL(website.match(/^https?:\/\//i) ? website : `https://${website}`); }
  catch { throw new AppError('Company website must be a valid URL or hostname', 400); }
  return url.hostname.toLowerCase().replace(/^www\./, '');
};

const findCompanyByWebsiteHost = async (websiteHost) => {
  if (!websiteHost) return null;
  const escapedHost = websiteHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const website = {
    website: { $regex: `^(https?://)?(www\\.)?${escapedHost}(?::\\d+)?(?:/|$)`, $options: 'i' }
  };
  const active = await Company.findOne({ ...website, isArchived: false })
    .select('_id name website industry location assignedManager isArchived');
  if (active) return active;
  return Company.findOne(website).select('_id name website industry location assignedManager isArchived');
};

const notifyAssignmentManager = async (managerId, request) => Notification.create({
  userId: managerId,
  type: 'LEAD_ASSIGNMENT_REQUESTED',
  title: 'New lead assignment request',
  message: 'A website enquiry is awaiting your assignment decision.',
  entityType: 'LeadAssignmentRequest',
  entityId: request._id
});

const notifyAdminsUnassigned = async (request) => {
  const admins = await User.find({ role: 'Admin', isActive: true }).select('_id');
  if (!admins.length) return [];
  return Notification.insertMany(admins.map(({ _id }) => ({
    userId: _id,
    type: 'LEAD_ASSIGNMENT_UNASSIGNED',
    title: 'Website lead needs assignment',
    message: 'A website lead has no available Sales Manager and needs review.',
    entityType: 'LeadAssignmentRequest',
    entityId: request._id
  })));
};

const rankedActiveManagers = async (exclude = []) => {
  const managers = await User.find({ role: 'Sales Manager', isActive: true, _id: { $nin: exclude } }).select('_id name');
  if (!managers.length) return [];
  const companyCounts = await Company.aggregate([
    { $match: { assignedManager: { $in: managers.map(({ _id }) => _id) }, isArchived: false } },
    { $group: { _id: '$assignedManager', count: { $sum: 1 } } }
  ]);
  const counts = new Map(companyCounts.map(({ _id, count }) => [_id.toString(), count]));
  return managers.sort((left, right) =>
    (counts.get(left._id.toString()) || 0) - (counts.get(right._id.toString()) || 0) ||
    left.name.localeCompare(right.name)
  );
};

const createAssignmentRequest = async (company, lead) => {
  const existingManager = company.assignedManager
    ? await User.findOne({ _id: company.assignedManager, role: 'Sales Manager', isActive: true }).select('_id')
    : null;
  if (existingManager) {
    return LeadAssignmentRequest.create({
      companyId: company._id,
      leadId: lead._id,
      managerId: existingManager._id,
      attemptedManagerIds: [existingManager._id],
      status: 'Accepted',
      resolvedAt: new Date()
    });
  }

  const managers = await rankedActiveManagers();
  if (managers.length === 1) {
    const request = await LeadAssignmentRequest.create({
      companyId: company._id,
      leadId: lead._id,
      managerId: managers[0]._id,
      attemptedManagerIds: [managers[0]._id],
      status: 'Accepted',
      resolvedAt: new Date()
    });
    try {
      company.assignedManager = managers[0]._id;
      await company.save();
    } catch (error) {
      await LeadAssignmentRequest.deleteOne({ _id: request._id });
      throw error;
    }
    return request;
  }

  const request = await LeadAssignmentRequest.create({
    companyId: company._id,
    leadId: lead._id,
    managerId: managers[0]?._id || null,
    attemptedManagerIds: managers[0] ? [managers[0]._id] : [],
    status: managers.length ? 'Pending' : 'Unassigned',
    resolvedAt: managers.length ? null : new Date()
  });
  try {
    if (managers.length) await notifyAssignmentManager(managers[0]._id, request);
    else await notifyAdminsUnassigned(request);
  } catch (error) {
    await LeadAssignmentRequest.deleteOne({ _id: request._id });
    throw error;
  }
  return request;
};

const validateContactSubmission = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('Contact submission must be an object', 400);
  validateActivityInput({
    sessionId: payload.sessionId,
    visitorId: payload.visitorId,
    eventType: 'Contact Form Submission',
    visitedPage: '/demo-erp/contact'
  });
  const company = payload.company || {};
  const contact = payload.contact || {};
  if (!String(company.name || '').trim() || !String(company.industry || '').trim() || !String(company.location || '').trim()) {
    throw new AppError('Company name, industry, and location are required', 400);
  }
  if (!String(contact.firstName || '').trim() || !String(contact.lastName || '').trim() || !String(contact.email || '').trim()) {
    throw new AppError('Contact firstName, lastName, and email are required', 400);
  }
  if (company.website) normalizeWebsiteHost(company.website);
  if (payload.message && String(payload.message).length > 2000) throw new AppError('Enquiry message is too long', 400);
};

export const submitContactForm = async (actor, payload) => {
  validateContactSubmission(payload);
  const websiteHost = normalizeWebsiteHost(payload.company.website);
  const matchedCompany = await findCompanyByWebsiteHost(websiteHost);
  if (matchedCompany?.isArchived) throw new AppError('The matching company is archived and cannot receive a website lead', 409);

  const activityResult = await recordActivity(actor, {
    visitorId: payload.visitorId,
    sessionId: payload.sessionId,
    eventType: 'Contact Form Submission',
    visitedPage: '/demo-erp/contact',
    companyId: matchedCompany?._id || null,
    metadata: { form: 'visitor-enquiry' }
  });
  if (activityResult.duplicate) throw new AppError('A contact enquiry was already submitted in this session', 409);

  let company = matchedCompany;
  const previousAssignedManager = company?.assignedManager || null;
  let contact;
  let createdCompany = false;
  let createdContact = false;
  let lead;
  let assignmentRequest;
  try {
    if (!company) {
      const created = await createCompanyForVisitor({
        name: payload.company.name,
        website: payload.company.website || null,
        industry: payload.company.industry,
        location: payload.company.location,
        employeeCount: payload.company.employeeCount,
        annualRevenue: payload.company.annualRevenue,
        companySize: payload.company.companySize
      }, payload.contact);
      company = created.company;
      contact = created.contact;
      createdCompany = true;
      createdContact = true;
    } else {
      const resolved = await resolveVisitorContact(company._id, payload.contact);
      contact = resolved.contact;
      createdContact = resolved.created;
    }
    lead = await createVisitorLead({
      companyId: company._id,
      contactId: contact._id,
      title: String(payload.subject || '').trim().slice(0, 180) || `Website enquiry - ${company.name}`.slice(0, 180),
      notes: payload.message
    });
    assignmentRequest = await createAssignmentRequest(company, lead);
    await Activity.updateMany({
      visitorId: String(payload.visitorId).trim(),
      sessionId: String(payload.sessionId).trim(),
      companyId: null
    }, { $set: { companyId: company._id } });
  } catch (error) {
    if (activityResult.activity?._id) await Activity.deleteOne({ _id: activityResult.activity._id });
    if (assignmentRequest?._id) {
      await Notification.deleteMany({ entityType: 'LeadAssignmentRequest', entityId: assignmentRequest._id });
      await LeadAssignmentRequest.deleteOne({ _id: assignmentRequest._id });
    }
    if (lead?._id) await Lead.deleteOne({ _id: lead._id });
    if (createdCompany && company?._id) {
      await Contact.deleteMany({ companyId: company._id });
      await Company.deleteOne({ _id: company._id });
    } else if (createdContact && contact?._id) {
      await Contact.deleteOne({ _id: contact._id });
    }
    if (!createdCompany && company?._id && !previousAssignedManager && company.assignedManager) {
      await Company.updateOne({ _id: company._id, assignedManager: company.assignedManager }, { $set: { assignedManager: null } });
    }
    throw error;
  }

  return {
    company: { id: company._id, name: company.name },
    lead: { id: lead._id, title: lead.title },
    routing: { status: assignmentRequest.status }
  };
};

export const listLeadAssignmentRequests = async (actor, query) => {
  const match = {};
  if (actor.role === 'Sales Manager') match.managerId = actor._id;
  else if (actor.role !== 'Admin') throw new AppError('Only Sales Managers and Admins can view assignment requests', 403);
  if (query.status && ['Pending', 'Accepted', 'Unassigned'].includes(query.status)) match.status = query.status;
  const requests = await LeadAssignmentRequest.find(match)
    .populate('companyId', 'name')
    .populate('leadId', 'title stage')
    .populate('managerId', 'name email')
    .sort({ createdAt: -1 })
    .limit(100);
  return { requests };
};

const getAssignmentRequest = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid assignment request identifier', 400);
  const request = await LeadAssignmentRequest.findById(id);
  if (!request) throw new AppError('Assignment request not found', 404);
  if (actor.role !== 'Admin' && (actor.role !== 'Sales Manager' || !equalsId(request.managerId, actor._id))) {
    throw new AppError('You cannot access this assignment request', 403);
  }
  if (request.status !== 'Pending') throw new AppError('Assignment request is no longer pending', 409);
  return request;
};

export const acceptLeadAssignment = async (actor, id) => {
  const request = await getAssignmentRequest(actor, id);
  const managerId = request.managerId;
  const manager = await User.findOne({ _id: managerId, role: 'Sales Manager', isActive: true });
  if (!manager) throw new AppError('The requested Sales Manager is no longer active', 409);
  const company = await Company.findById(request.companyId);
  if (!company) throw new AppError('Company not found', 404);
  if (company.assignedManager && !equalsId(company.assignedManager, managerId)) {
    throw new AppError('Company has already been assigned to another Sales Manager', 409);
  }
  const resolvedAt = new Date();
  const acceptedRequest = await LeadAssignmentRequest.findOneAndUpdate(
    { _id: request._id, status: 'Pending', managerId },
    { $set: { status: 'Accepted', resolvedAt } },
    { new: true }
  );
  if (!acceptedRequest) throw new AppError('Assignment request is no longer pending', 409);
  company.assignedManager = managerId;
  try {
    await company.save();
  } catch (error) {
    await LeadAssignmentRequest.updateOne(
      { _id: request._id, status: 'Accepted', managerId },
      { $set: { status: 'Pending', resolvedAt: null } }
    );
    throw error;
  }
  await Notification.updateMany({ entityType: 'LeadAssignmentRequest', entityId: request._id }, { $set: { isRead: true } });
  return acceptedRequest;
};

export const rejectLeadAssignment = async (actor, id) => {
  const request = await getAssignmentRequest(actor, id);
  const previousManagerId = request.managerId;
  const attemptedManagerIds = [...new Set([...request.attemptedManagerIds, previousManagerId].filter(Boolean).map(String))]
    .map((managerId) => new mongoose.Types.ObjectId(managerId));
  const nextManager = (await rankedActiveManagers(attemptedManagerIds))[0];
  if (nextManager) {
    const updatedRequest = await LeadAssignmentRequest.findOneAndUpdate(
      { _id: request._id, status: 'Pending', managerId: previousManagerId },
      { $set: { managerId: nextManager._id, attemptedManagerIds: attemptedManagerIds.concat(nextManager._id) } },
      { new: true }
    );
    if (!updatedRequest) throw new AppError('Assignment request is no longer pending', 409);
    try {
      await notifyAssignmentManager(nextManager._id, updatedRequest);
    } catch (error) {
      await LeadAssignmentRequest.updateOne(
        { _id: request._id, status: 'Pending', managerId: nextManager._id },
        { $set: { managerId: previousManagerId, attemptedManagerIds: request.attemptedManagerIds } }
      );
      throw error;
    }
    await Notification.updateMany({
      entityType: 'LeadAssignmentRequest',
      entityId: request._id,
      userId: previousManagerId
    }, { $set: { isRead: true } });
    return updatedRequest;
  }
  const adminNotifications = await notifyAdminsUnassigned(request);
  const unassignedRequest = await LeadAssignmentRequest.findOneAndUpdate(
    { _id: request._id, status: 'Pending', managerId: previousManagerId },
    { $set: { managerId: null, attemptedManagerIds, status: 'Unassigned', resolvedAt: new Date() } },
    { new: true }
  );
  if (!unassignedRequest) {
    if (adminNotifications.length) await Notification.deleteMany({ _id: { $in: adminNotifications.map(({ _id }) => _id) } });
    throw new AppError('Assignment request is no longer pending', 409);
  }
  await Notification.updateMany({
    entityType: 'LeadAssignmentRequest',
    entityId: request._id,
    userId: previousManagerId
  }, { $set: { isRead: true } });
  return unassignedRequest;
};
