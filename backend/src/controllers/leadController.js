import asyncHandler from '../utils/asyncHandler.js';
import { listLeads, createLead, getLead, updateLead, addLeadNote, approveLead, rejectLead, deleteLead } from '../services/leadService.js';

export const getLeads = asyncHandler(async (req, res) => res.json(await listLeads(req.user, req.query)));
export const addLead = asyncHandler(async (req, res) => res.status(201).json({ lead: await createLead(req.user, req.body) }));
export const getLeadById = asyncHandler(async (req, res) => res.json({ lead: await getLead(req.user, req.params.id) }));
export const patchLead = asyncHandler(async (req, res) => res.json({ lead: await updateLead(req.user, req.params.id, req.body) }));
export const addNote = asyncHandler(async (req, res) => res.json({ lead: await addLeadNote(req.user, req.params.id, req.body.text) }));
export const approveLeadById = asyncHandler(async (req, res) => res.json({ lead: await approveLead(req.user, req.params.id) }));
export const rejectLeadById = asyncHandler(async (req, res) => { await rejectLead(req.user, req.params.id); res.status(204).send(); });
export const removeLead = asyncHandler(async (req, res) => { await deleteLead(req.user, req.params.id); res.status(204).send(); });
