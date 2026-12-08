import asyncHandler from '../utils/asyncHandler.js';
import { provisionUser, listUsers, updateUser, deleteUser, publicUser } from '../services/userService.js';

export const getUsers = asyncHandler(async (req, res) => res.json({ users: (await listUsers(req.user)).map(publicUser) }));
export const createUser = asyncHandler(async (req, res) => res.status(201).json({ user: publicUser(await provisionUser(req.user, req.body)) }));
export const patchUser = asyncHandler(async (req, res) => res.json({ user: publicUser(await updateUser(req.user, req.params.id, req.body)) }));
export const removeUser = asyncHandler(async (req, res) => { await deleteUser(req.user, req.params.id); res.status(204).send(); });
