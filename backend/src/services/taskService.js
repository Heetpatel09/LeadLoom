import mongoose from 'mongoose';
import Task, { INCOMPLETE_TASK_STATUSES, TASK_STATUSES } from '../models/Task.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { getCompany } from './companyService.js';
import { getLead } from './leadService.js';
import { createNotification } from './notificationService.js';

const REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000;
const allowedRoles = ['Admin', 'Sales Manager', 'Sales Representative', 'Marketing Manager'];
const equalsId = (left, right) => left?.toString() === right?.toString();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const taskScope = async (actor) => {
  if (!allowedRoles.includes(actor.role)) throw new AppError('You are not authorized to access tasks', 403);
  if (actor.role === 'Admin') return {};
  if (actor.role === 'Sales Manager') {
    const reportIds = await User.find({ role: 'Sales Representative', managerId: actor._id }).distinct('_id');
    return { assignedTo: { $in: [actor._id, ...reportIds] } };
  }
  return { assignedTo: actor._id };
};

const parseAssignee = async (actor, value = actor._id) => {
  if (!mongoose.isValidObjectId(value)) throw new AppError('Invalid assignee identifier', 400);
  const assignee = await User.findById(value);
  if (!assignee || !assignee.isActive) throw new AppError('Assignee must be an active user', 400);
  if (actor.role === 'Admin') return assignee._id;
  if (equalsId(assignee._id, actor._id)) return assignee._id;
  if (actor.role === 'Sales Manager' && assignee.role === 'Sales Representative' && equalsId(assignee.managerId, actor._id)) {
    return assignee._id;
  }
  throw new AppError('You cannot assign tasks to this user', 403);
};

const assertVisibleAssignee = async (actor, value) => {
  const assignee = await User.findById(value).select('_id role managerId');
  if (!assignee) throw new AppError('Assignee not found', 404);
  if (actor.role === 'Admin' || equalsId(assignee._id, actor._id)) return;
  if (actor.role === 'Sales Manager' && assignee.role === 'Sales Representative' && equalsId(assignee.managerId, actor._id)) return;
  throw new AppError('You cannot view tasks for this user', 403);
};

const parseDueDate = (value) => {
  const dueDate = new Date(value);
  if (value === undefined || value === null || value === '' || Number.isNaN(dueDate.getTime())) {
    throw new AppError('A valid dueDate is required', 400);
  }
  return dueDate;
};

const parseOptionalId = (value, label) => {
  if (value === undefined || value === null || value === '') return null;
  if (!mongoose.isValidObjectId(value)) throw new AppError(`Invalid ${label} identifier`, 400);
  return new mongoose.Types.ObjectId(value);
};

const validateLinks = async (actor, companyId, leadId) => {
  let lead = null;
  if (leadId) lead = await getLead(actor, leadId);
  if (companyId && lead && !equalsId(companyId, lead.companyId?._id || lead.companyId)) {
    throw new AppError('leadId must belong to companyId', 400);
  }
  const resolvedCompanyId = companyId || (lead && (lead.companyId?._id || lead.companyId)) || null;
  if (resolvedCompanyId) await getCompany(actor, resolvedCompanyId);
  return { companyId: resolvedCompanyId, leadId: leadId || null };
};

const populatedTask = (query) => query
  .select('+statusBeforeOverdue')
  .populate('assignedTo', 'name role managerId')
  .populate('createdBy', 'name role')
  .populate('companyId', 'name industry isArchived')
  .populate('leadId', 'title stage approvalStatus');

const synchronizeOverdueTasks = async (scope = {}, now = new Date()) => {
  const expired = await Task.find({
    ...scope,
    status: { $in: INCOMPLETE_TASK_STATUSES },
    dueDate: { $lt: now }
  }).select('+statusBeforeOverdue');
  for (const task of expired) {
    await Task.updateOne(
      { _id: task._id, status: task.status, dueDate: { $lt: now } },
      { $set: { status: 'Overdue', statusBeforeOverdue: task.status } }
    );
  }

  const extended = await Task.find({
    ...scope,
    status: 'Overdue',
    dueDate: { $gte: now }
  }).select('+statusBeforeOverdue');
  for (const task of extended) {
    await Task.updateOne(
      { _id: task._id, status: 'Overdue', dueDate: { $gte: now } },
      { $set: { status: task.statusBeforeOverdue || 'Pending' }, $unset: { statusBeforeOverdue: 1 } }
    );
  }
  return { overdue: expired.length, restored: extended.length };
};

const notifyTaskDueSoon = async (taskId, now = new Date()) => {
  const dueBefore = new Date(now.getTime() + REMINDER_WINDOW_MS);
  const claim = await Task.updateOne({
    _id: taskId,
    status: { $in: INCOMPLETE_TASK_STATUSES },
    dueDate: { $gte: now, $lte: dueBefore },
    dueSoonNotifiedAt: null
  }, { $set: { dueSoonNotifiedAt: now } });
  if (!claim.modifiedCount) return false;

  const task = await Task.findById(taskId).select('title assignedTo dueDate');
  try {
    await createNotification({
      userId: task.assignedTo,
      type: 'TASK_DUE_SOON',
      title: 'Task due soon',
      message: `"${task.title}" is due within 48 hours.`,
      entityType: 'Task',
      entityId: task._id
    });
  } catch (error) {
    await Task.updateOne({ _id: taskId, dueSoonNotifiedAt: now }, { $set: { dueSoonNotifiedAt: null } });
    throw error;
  }
  return true;
};

export const checkTaskReminders = async (scope = {}, now = new Date()) => {
  const statusChanges = await synchronizeOverdueTasks(scope, now);
  const dueBefore = new Date(now.getTime() + REMINDER_WINDOW_MS);
  const candidates = await Task.find({
    ...scope,
    status: { $in: INCOMPLETE_TASK_STATUSES },
    dueDate: { $gte: now, $lte: dueBefore },
    dueSoonNotifiedAt: null
  }).select('_id');
  let notified = 0;
  for (const { _id } of candidates) {
    if (await notifyTaskDueSoon(_id, now)) notified += 1;
  }
  return { checked: candidates.length, notified, ...statusChanges };
};

export const listTasks = async (actor, query = {}) => {
  const scope = await taskScope(actor);
  await synchronizeOverdueTasks(scope);
  const filter = { ...scope };
  if (query.status && query.status !== 'All') {
    if (!TASK_STATUSES.includes(query.status)) throw new AppError('Invalid task status', 400);
    filter.status = query.status;
  }
  if (query.assignedTo) {
    if (!mongoose.isValidObjectId(query.assignedTo)) throw new AppError('Invalid assignee identifier', 400);
    await assertVisibleAssignee(actor, query.assignedTo);
    filter.assignedTo = new mongoose.Types.ObjectId(query.assignedTo);
  }
  if (query.companyId) {
    if (!mongoose.isValidObjectId(query.companyId)) throw new AppError('Invalid company identifier', 400);
    await getCompany(actor, query.companyId);
    filter.companyId = new mongoose.Types.ObjectId(query.companyId);
  }
  if (query.leadId) {
    if (!mongoose.isValidObjectId(query.leadId)) throw new AppError('Invalid lead identifier', 400);
    await getLead(actor, query.leadId);
    filter.leadId = new mongoose.Types.ObjectId(query.leadId);
  }
  if (query.search !== undefined && typeof query.search !== 'string') throw new AppError('search must be a string', 400);
  if (query.search?.trim()) {
    const expression = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ title: expression }, { description: expression }];
  }
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const direction = query.order === 'desc' ? -1 : 1;
  if (query.order && !['asc', 'desc'].includes(query.order)) throw new AppError('order must be asc or desc', 400);
  const [tasks, total] = await Promise.all([
    populatedTask(Task.find(filter).sort({ dueDate: direction, _id: 1 }).skip((page - 1) * limit).limit(limit)),
    Task.countDocuments(filter)
  ]);
  return { tasks, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const createTask = async (actor, payload = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('Task payload must be an object', 400);
  const allowedFields = ['title', 'description', 'assignedTo', 'companyId', 'leadId', 'dueDate', 'status'];
  if (Object.keys(payload).some((field) => !allowedFields.includes(field))) throw new AppError('Task contains unsupported fields', 400);
  if (!String(payload.title || '').trim()) throw new AppError('Task title is required', 400);
  const dueDate = parseDueDate(payload.dueDate);
  const assignedTo = await parseAssignee(actor, payload.assignedTo || actor._id);
  const companyId = parseOptionalId(payload.companyId, 'company');
  const leadId = parseOptionalId(payload.leadId, 'lead');
  const links = await validateLinks(actor, companyId, leadId);
  const requestedStatus = payload.status || 'Pending';
  if (!TASK_STATUSES.includes(requestedStatus) || requestedStatus === 'Overdue') {
    throw new AppError('Task status must be Pending, In Progress, or Completed', 400);
  }
  const task = new Task({
    title: payload.title,
    description: payload.description ?? '',
    assignedTo,
    createdBy: actor._id,
    ...links,
    dueDate,
    status: requestedStatus,
    completedAt: requestedStatus === 'Completed' ? new Date() : null
  });
  if (requestedStatus !== 'Completed' && dueDate < new Date()) {
    task.statusBeforeOverdue = requestedStatus;
    task.status = 'Overdue';
  }
  await task.save();
  await notifyTaskDueSoon(task._id);
  return populatedTask(Task.findById(task._id));
};

const findAccessibleTask = async (actor, taskId) => {
  if (!mongoose.isValidObjectId(taskId)) throw new AppError('Invalid task identifier', 400);
  const task = await Task.findById(taskId).select('+statusBeforeOverdue');
  if (!task) throw new AppError('Task not found', 404);
  const scope = await taskScope(actor);
  const visible = await Task.exists({ _id: task._id, ...scope });
  if (!visible) throw new AppError('You cannot access this task', 403);
  await synchronizeOverdueTasks({ _id: task._id });
  return Task.findById(task._id).select('+statusBeforeOverdue');
};

export const getTask = async (actor, taskId) => {
  const task = await findAccessibleTask(actor, taskId);
  return populatedTask(Task.findById(task._id));
};

export const updateTask = async (actor, taskId, payload = {}) => {
  const task = await findAccessibleTask(actor, taskId);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('Task payload must be an object', 400);
  const allowedFields = ['title', 'description', 'assignedTo', 'companyId', 'leadId', 'dueDate', 'status'];
  if (Object.keys(payload).some((field) => !allowedFields.includes(field))) throw new AppError('Task contains unsupported fields', 400);
  if (actor.role === 'Sales Representative' && Object.keys(payload).some((field) => field !== 'status')) {
    throw new AppError('Sales Representatives can update task status only', 403);
  }
  if (Object.hasOwn(payload, 'title')) {
    if (!String(payload.title).trim()) throw new AppError('Task title is required', 400);
    task.title = payload.title;
  }
  if (Object.hasOwn(payload, 'description')) task.description = payload.description ?? '';
  if (Object.hasOwn(payload, 'assignedTo')) task.assignedTo = await parseAssignee(actor, payload.assignedTo);
  if (Object.hasOwn(payload, 'dueDate')) task.dueDate = parseDueDate(payload.dueDate);

  const companyId = Object.hasOwn(payload, 'companyId')
    ? parseOptionalId(payload.companyId, 'company')
    : task.companyId;
  const leadId = Object.hasOwn(payload, 'leadId')
    ? parseOptionalId(payload.leadId, 'lead')
    : task.leadId;
  if (Object.hasOwn(payload, 'companyId') || Object.hasOwn(payload, 'leadId')) {
    const links = await validateLinks(actor, companyId, leadId);
    task.companyId = links.companyId;
    task.leadId = links.leadId;
  }

  const requestedStatus = payload.status;
  if (requestedStatus !== undefined) {
    if (!TASK_STATUSES.includes(requestedStatus) || requestedStatus === 'Overdue') {
      throw new AppError('Task status must be Pending, In Progress, or Completed', 400);
    }
    if (requestedStatus === 'Completed') {
      task.status = 'Completed';
      task.completedAt = task.completedAt || new Date();
      task.statusBeforeOverdue = null;
    } else {
      task.completedAt = null;
      task.statusBeforeOverdue = requestedStatus;
      task.status = task.dueDate < new Date() ? 'Overdue' : requestedStatus;
    }
  } else if (task.status === 'Overdue' && task.dueDate >= new Date()) {
    task.status = task.statusBeforeOverdue || 'Pending';
    task.statusBeforeOverdue = null;
    task.completedAt = null;
  } else if (task.status !== 'Completed' && task.dueDate < new Date()) {
    task.statusBeforeOverdue = task.status === 'Overdue'
      ? task.statusBeforeOverdue || 'Pending'
      : task.status;
    task.status = 'Overdue';
  }
  await task.save();
  await notifyTaskDueSoon(task._id);
  return populatedTask(Task.findById(task._id));
};

export const deleteTask = async (actor, taskId) => {
  if (actor.role !== 'Admin') throw new AppError('Only Admins can delete tasks', 403);
  if (!mongoose.isValidObjectId(taskId)) throw new AppError('Invalid task identifier', 400);
  const result = await Task.deleteOne({ _id: taskId });
  if (!result.deletedCount) throw new AppError('Task not found', 404);
};
