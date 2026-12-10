import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError('Authentication required', 401);
  if (!process.env.JWT_SECRET) throw new AppError('Authentication is not configured', 500);
  let decoded;
  try { decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET); }
  catch { throw new AppError('Invalid or expired token', 401); }
  const user = await User.findById(decoded.id);
  if (!user) throw new AppError('User no longer exists', 401);
  if (!user.isActive) throw new AppError('Account is inactive', 401);
  req.user = user;
  next();
});

export const optionalProtect = asyncHandler(async (req, res, next) => {
  if (!req.headers.authorization) return next();
  return protect(req, res, next);
});

export const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return next(new AppError('You are not authorized for this action', 403));
  next();
};
