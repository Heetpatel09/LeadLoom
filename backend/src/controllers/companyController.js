import asyncHandler from '../utils/asyncHandler.js';
import { createCompany, listCompanies, getCompany, updateCompany, setArchived, requestDeletion, deleteCompany, getAssignmentOptions } from '../services/companyService.js';
import { getCompanyIntent } from '../services/intentScoringService.js';

export const getCompanies = asyncHandler(async (req, res) => res.json(await listCompanies(req.user, req.query)));
export const getCompanyIntentScore = asyncHandler(async (req, res) => res.json({ intent: await getCompanyIntent(req.user, req.params.id) }));
export const getCompanyAssignmentOptions = asyncHandler(async (req, res) => res.json({ options: await getAssignmentOptions(req.user) }));
export const addCompany = asyncHandler(async (req, res) => res.status(201).json({ company: await createCompany(req.user, req.body) }));
export const getCompanyById = asyncHandler(async (req, res) => res.json({ company: await getCompany(req.user, req.params.id) }));
export const patchCompany = asyncHandler(async (req, res) => res.json({ company: await updateCompany(req.user, req.params.id, req.body) }));
export const archiveCompany = asyncHandler(async (req, res) => res.json({ company: await setArchived(req.user, req.params.id, req.body.isArchived !== false) }));
export const restoreCompany = asyncHandler(async (req, res) => res.json({ company: await setArchived(req.user, req.params.id, false) }));
export const applyDeletionRequest = asyncHandler(async (req, res) => res.json({ company: await requestDeletion(req.user, req.params.id) }));
export const removeCompany = asyncHandler(async (req, res) => { await deleteCompany(req.user, req.params.id); res.status(204).send(); });
