import jwt from 'jsonwebtoken';
import AppError from './AppError.js';

export const signToken = (user) => {
  if (!process.env.JWT_SECRET) throw new AppError('Authentication is not configured', 500);
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
};
