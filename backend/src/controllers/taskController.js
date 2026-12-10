import asyncHandler from '../utils/asyncHandler.js';
import { checkTaskReminders, createTask, deleteTask, getTask, listTasks, updateTask } from '../services/taskService.js';

export const getTasks = asyncHandler(async (req, res) => res.json(await listTasks(req.user, req.query)));
export const addTask = asyncHandler(async (req, res) => res.status(201).json({ task: await createTask(req.user, req.body) }));
export const getTaskById = asyncHandler(async (req, res) => res.json({ task: await getTask(req.user, req.params.id) }));
export const patchTask = asyncHandler(async (req, res) => res.json({ task: await updateTask(req.user, req.params.id, req.body) }));
export const removeTask = asyncHandler(async (req, res) => { await deleteTask(req.user, req.params.id); res.status(204).send(); });
export const checkReminders = asyncHandler(async (req, res) => res.json(await checkTaskReminders()));
