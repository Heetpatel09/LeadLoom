import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import User, { ROLES } from '../models/User.js';
import AppError from '../utils/AppError.js';
import { notifyUserLifecycle } from './notificationService.js';

const cleanEmail = (email) => email.trim().toLowerCase();
const hashPassword = (password) => bcrypt.hash(password, 12);
const isSelf = (actor, target) => actor._id.equals(target._id);
const REGISTRATION_ROLES = ['Sales Manager', 'Marketing Manager', 'Sales Representative'];
const assertPassword = (password) => {
  if (typeof password !== 'string' || password.length < 8) throw new AppError('Password must be at least 8 characters', 400);
};

export const publicUser = (user) => ({
  id: user._id, name: user.name, email: user.email, role: user.role,
  managerId: user.managerId, isActive: user.isActive, createdAt: user.createdAt, updatedAt: user.updatedAt
});

export const register = async ({ name, email, password, role }) => {
  if (!REGISTRATION_ROLES.includes(role)) throw new AppError('Select a valid registration role', 400);
  assertPassword(password);
  const normalizedEmail = cleanEmail(email);
  if (await User.exists({ email: normalizedEmail })) throw new AppError('Email is already registered', 409);
  return User.create({ name: name.trim(), email: normalizedEmail, passwordHash: await hashPassword(password), role, isActive: false });
};

export const login = async ({ email, password }) => {
  const user = await User.findOne({ email: cleanEmail(email) }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new AppError('Invalid email or password', 401);
  if (!user.isActive) throw new AppError('Account is pending approval or inactive', 403);
  return user;
};

const validateManager = async (managerId, role) => {
  if (managerId === undefined) return undefined;
  if (managerId === null || managerId === '') return null;
  if (!mongoose.isValidObjectId(managerId)) throw new AppError('Invalid manager identifier', 400);
  const manager = await User.findById(managerId);
  if (!manager || !manager.isActive) throw new AppError('Manager must be an active user', 400);
  if (manager.role !== 'Sales Manager' && manager.role !== 'Admin') throw new AppError('Manager must be a Sales Manager or Admin', 400);
  if (role !== 'Sales Representative') throw new AppError('Only Sales Representatives can have a manager', 400);
  return manager._id;
};

export const provisionUser = async (actor, payload) => {
  const role = payload.role || 'Sales Representative';
  if (!ROLES.includes(role)) throw new AppError('Invalid role', 400);
  if (actor.role === 'Sales Manager' && role !== 'Sales Representative') throw new AppError('Sales Managers can create Sales Representatives only', 403);
  if (actor.role !== 'Admin' && actor.role !== 'Sales Manager') throw new AppError('You are not authorized for this action', 403);
  if (role === 'Admin' && await User.exists({ role: 'Admin' })) throw new AppError('Only one Admin account may exist', 409);
  assertPassword(payload.password);
  const email = cleanEmail(payload.email);
  if (await User.exists({ email })) throw new AppError('Email is already registered', 409);
  const requestedManagerId = await validateManager(payload.managerId, role);
  if (actor.role === 'Sales Manager' && payload.managerId !== undefined && !requestedManagerId?.equals(actor._id)) {
    throw new AppError('Sales Managers must assign Sales Representatives to themselves', 403);
  }
  const managerId = actor.role === 'Sales Manager' ? actor._id : requestedManagerId;
  return User.create({ name: payload.name.trim(), email, passwordHash: await hashPassword(payload.password), role, managerId, isActive: payload.isActive ?? true });
};

export const listUsers = async (actor) => User.find(actor.role === 'Sales Manager' ? { role: 'Sales Representative' } : {}).sort({ createdAt: -1 });

export const updateUser = async (actor, id, payload) => {
  const target = await User.findById(id);
  if (!target) throw new AppError('User not found', 404);
  if (actor.role === 'Sales Manager' && target.role !== 'Sales Representative') throw new AppError('Sales Managers can manage Sales Representatives only', 403);
  if (actor.role !== 'Admin' && actor.role !== 'Sales Manager') throw new AppError('You are not authorized for this action', 403);
  if (target.role === 'Admin') throw new AppError('The Admin account may only be removed through its own deletion request', 403);
  if (isSelf(actor, target) && payload.isActive === false) throw new AppError('Users cannot deactivate their own account', 403);
  if (actor.role === 'Sales Manager' && payload.role && payload.role !== 'Sales Representative') throw new AppError('Sales Managers cannot change roles', 403);
  if (payload.role) {
    if (!ROLES.includes(payload.role)) throw new AppError('Invalid role', 400);
    if (payload.role === 'Admin' && await User.exists({ role: 'Admin' })) throw new AppError('Only one Admin account may exist', 409);
    target.role = payload.role;
  }
  if (payload.name !== undefined) { if (!String(payload.name).trim()) throw new AppError('Name cannot be empty', 400); target.name = payload.name.trim(); }
  if (payload.managerId !== undefined) target.managerId = await validateManager(payload.managerId, target.role);
  if (payload.isActive !== undefined) target.isActive = Boolean(payload.isActive);
  await target.save();
  if (payload.isActive === false) await notifyUserLifecycle({ recipientId: target.managerId || await findLifecycleRecipient(target), type: 'USER_DEACTIVATED', subject: target });
  return target;
};

const findLifecycleRecipient = async (subject) => {
  const senior = await User.findOne({ role: 'Sales Manager', isActive: true }).sort({ createdAt: 1 });
  if (senior) return senior._id;
  const admin = await User.findOne({ role: 'Admin', isActive: true });
  return admin?._id || null;
};

export const dependentReferences = async (userId) => {
  const dependencies = [];
  for (const modelName of mongoose.modelNames()) {
    const model = mongoose.model(modelName);
    for (const [path, schemaType] of Object.entries(model.schema.paths)) {
      if (schemaType.options?.ref === 'User') {
        const count = await model.countDocuments({ [path]: userId });
        if (count) dependencies.push({ model: modelName, field: path, count });
      }
    }
  }
  return dependencies;
};

export const deleteUser = async (actor, id) => {
  const target = await User.findById(id);
  if (!target) throw new AppError('User not found', 404);
  const self = isSelf(actor, target);
  if (target.role === 'Admin' && !self) throw new AppError('Only the sole Admin may delete its own account', 403);
  if (self && target.role !== 'Admin') throw new AppError('Users cannot delete their own account', 403);
  if (actor.role === 'Sales Manager' && target.role !== 'Sales Representative') throw new AppError('Sales Managers can delete Sales Representatives only', 403);
  if (actor.role !== 'Admin' && actor.role !== 'Sales Manager') throw new AppError('You are not authorized for this action', 403);
  const dependencies = await dependentReferences(target._id);
  if (dependencies.length) throw new AppError('Linked records must be reassigned or cleared before deletion', 409);
  const recipientId = target.managerId || await findLifecycleRecipient(target);
  await User.deleteOne({ _id: target._id });
  await notifyUserLifecycle({ recipientId, type: 'USER_DELETED', subject: target });
  return target;
};

export const updateOwnProfile = async (user, { name, email }) => {
  if (name !== undefined) { if (!String(name).trim()) throw new AppError('Name cannot be empty', 400); user.name = name.trim(); }
  if (email !== undefined) {
    const normalized = cleanEmail(email);
    if (normalized !== user.email && await User.exists({ email: normalized })) throw new AppError('Email is already registered', 409);
    user.email = normalized;
  }
  await user.save();
  return user;
};

export const changePassword = async (user, currentPassword, newPassword) => {
  assertPassword(newPassword);
  const withPassword = await User.findById(user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, withPassword.passwordHash))) throw new AppError('Current password is incorrect', 401);
  withPassword.passwordHash = await hashPassword(newPassword);
  await withPassword.save();
};
