import mongoose from 'mongoose';
import AppError from '../utils/AppError.js';

export const validateObjectId = (param = 'id') => (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params[param])) return next(new AppError('Invalid user identifier', 400));
  next();
};

export const requireFields = (...fields) => (req, res, next) => {
  const missing = fields.filter((field) => !req.body?.[field] || !String(req.body[field]).trim());
  if (missing.length) return next(new AppError(`Missing required field(s): ${missing.join(', ')}`, 400));
  next();
};
