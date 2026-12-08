import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { register, login, publicUser, updateOwnProfile, changePassword } from '../services/userService.js';
import { signToken } from '../utils/token.js';

export const registerUser = asyncHandler(async (req, res) => {
  const user = await register(req.body);
  res.status(201).json({ message: 'Registration submitted. An administrator or Sales Manager must approve your account.', user: publicUser(user) });
});
export const loginUser = asyncHandler(async (req, res) => {
  const user = await login(req.body);
  res.json({ token: signToken(user), user: publicUser(user) });
});
export const logoutUser = (req, res) => res.status(204).send();
export const getMe = (req, res) => res.json({ user: publicUser(req.user) });
export const updateMe = asyncHandler(async (req, res) => res.json({ user: publicUser(await updateOwnProfile(req.user, req.body)) }));
export const updatePassword = asyncHandler(async (req, res) => {
  if (!req.body.currentPassword || !req.body.newPassword) throw new AppError('Current password and new password are required', 400);
  await changePassword(req.user, req.body.currentPassword, req.body.newPassword);
  res.status(204).send();
});
