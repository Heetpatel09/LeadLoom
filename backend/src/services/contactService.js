import mongoose from 'mongoose';
import Contact from '../models/Contact.js';
import Company from '../models/Company.js';
import Lead from '../models/Lead.js';
import AppError from '../utils/AppError.js';

const isObjectId = (value) => mongoose.isValidObjectId(value);
const equalsId = (left, right) => left?.toString() === right?.toString();

const cleanPayload = (payload) => {
  const allowed = ['firstName', 'lastName', 'email', 'phone', 'designation', 'companyId'];
  return Object.fromEntries(Object.entries(payload).filter(([key]) => allowed.includes(key)));
};

const assertCompanyAccess = async (actor, companyId) => {
  if (!isObjectId(companyId)) throw new AppError('Invalid company identifier', 400);
  const company = await Company.findById(companyId);
  if (!company) throw new AppError('Company not found', 404);
  if (company.isArchived) throw new AppError('Archived companies cannot be used for contact mutations', 403);
  if (actor.role === 'Sales Manager' && !equalsId(company.assignedManager, actor._id)) {
    throw new AppError('You can only access companies managed by you', 403);
  }
  if (actor.role === 'Sales Representative' && !equalsId(company.assignedTo, actor._id)) {
    throw new AppError('You can only access assigned companies', 403);
  }
  return company;
};

const roleCompanyIds = async (actor) => {
  if (actor.role === 'Admin') return null;
  if (actor.role === 'Sales Manager') {
    return Company.find({ assignedManager: actor._id, isArchived: false }).distinct('_id');
  }
  if (actor.role === 'Sales Representative') {
    return Company.find({ assignedTo: actor._id, isArchived: false }).distinct('_id');
  }
  return Company.find({ isArchived: false }).distinct('_id');
};

export const listContacts = async (actor, query) => {
  const companyIds = await roleCompanyIds(actor);
  const match = companyIds === null ? {} : { companyId: { $in: companyIds } };
  if (query.companyId) {
    if (!isObjectId(query.companyId)) throw new AppError('Invalid company identifier', 400);
    match.companyId = new mongoose.Types.ObjectId(query.companyId);
  }
  if (query.search?.trim()) {
    const search = query.search.trim();
    match.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const [contacts, total] = await Promise.all([
    Contact.find(match).populate('companyId', 'name isArchived').sort({ firstName: 1, lastName: 1 }).skip((page - 1) * limit).limit(limit),
    Contact.countDocuments(match)
  ]);
  return { contacts, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const createContact = async (actor, payload) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only contact access', 403);
  const clean = cleanPayload(payload);
  if (!String(clean.firstName || '').trim() || !String(clean.lastName || '').trim() || !String(clean.email || '').trim()) {
    throw new AppError('firstName, lastName, and email are required', 400);
  }
  await assertCompanyAccess(actor, clean.companyId);
  return Contact.create(clean);
};

export const resolveVisitorContact = async (companyId, payload) => {
  const email = String(payload.email || '').trim().toLowerCase();
  const existing = await Contact.findOne({ companyId, email });
  if (existing) return { contact: existing, created: false };
  const contact = await Contact.create({
    firstName: payload.firstName,
    lastName: payload.lastName,
    email,
    phone: payload.phone || null,
    designation: payload.designation || null,
    companyId
  });
  return { contact, created: true };
};

export const getContact = async (actor, id) => {
  if (!isObjectId(id)) throw new AppError('Invalid contact identifier', 400);
  const contact = await Contact.findById(id).populate('companyId', 'name isArchived assignedManager assignedTo');
  if (!contact) throw new AppError('Contact not found', 404);
  const companyIds = await roleCompanyIds(actor);
  if (companyIds !== null && !companyIds.some((companyId) => equalsId(companyId, contact.companyId._id))) {
    throw new AppError('You cannot access this contact', 403);
  }
  return contact;
};

export const updateContact = async (actor, id, payload) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only contact access', 403);
  if (!isObjectId(id)) throw new AppError('Invalid contact identifier', 400);
  const contact = await Contact.findById(id);
  if (!contact) throw new AppError('Contact not found', 404);
  await assertCompanyAccess(actor, contact.companyId);
  const clean = cleanPayload(payload);
  if (Object.hasOwn(clean, 'companyId')) await assertCompanyAccess(actor, clean.companyId);
  if (clean.firstName !== undefined && !String(clean.firstName).trim()) throw new AppError('firstName is required', 400);
  if (clean.lastName !== undefined && !String(clean.lastName).trim()) throw new AppError('lastName is required', 400);
  if (clean.email !== undefined && !String(clean.email).trim()) throw new AppError('email is required', 400);
  Object.assign(contact, clean);
  await contact.save();
  return contact.populate('companyId', 'name isArchived');
};

export const deleteContact = async (actor, id) => {
  if (actor.role === 'Marketing Manager') throw new AppError('Marketing Managers have read-only contact access', 403);
  if (!isObjectId(id)) throw new AppError('Invalid contact identifier', 400);
  const contact = await Contact.findById(id);
  if (!contact) throw new AppError('Contact not found', 404);
  await assertCompanyAccess(actor, contact.companyId);
  const linkedLeads = await Lead.countDocuments({ contactId: contact._id });
  if (linkedLeads) throw new AppError('Linked leads must be reassigned or cleared before contact deletion', 409);
  await Contact.deleteOne({ _id: contact._id });
};
