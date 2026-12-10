import asyncHandler from '../utils/asyncHandler.js';
import { listActivities, recordActivity, submitContactForm } from '../services/activityService.js';
import { finalizeActivitySession } from '../services/intentScoringService.js';

export const getActivities = asyncHandler(async (req, res) => res.json(await listActivities(req.user, req.query)));
export const addActivity = asyncHandler(async (req, res) => res.status(201).json(await recordActivity(req.user, req.body)));
export const submitVisitorContactForm = asyncHandler(async (req, res) => res.status(201).json(await submitContactForm(req.user, req.body)));
export const closeActivitySession = asyncHandler(async (req, res) => res.json(await finalizeActivitySession(req.user, req.body)));
