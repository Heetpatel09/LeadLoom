import asyncHandler from '../utils/asyncHandler.js';
import { listLeadAssignmentRequests, acceptLeadAssignment, rejectLeadAssignment } from '../services/activityService.js';

export const getLeadAssignmentRequests = asyncHandler(async (req, res) => res.json(await listLeadAssignmentRequests(req.user, req.query)));
export const acceptLeadAssignmentRequest = asyncHandler(async (req, res) => res.json({ request: await acceptLeadAssignment(req.user, req.params.id) }));
export const rejectLeadAssignmentRequest = asyncHandler(async (req, res) => res.json({ request: await rejectLeadAssignment(req.user, req.params.id) }));
