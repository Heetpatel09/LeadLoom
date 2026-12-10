import asyncHandler from '../utils/asyncHandler.js';
import { listContacts, createContact, getContact, updateContact, deleteContact } from '../services/contactService.js';

export const getContacts = asyncHandler(async (req, res) => res.json(await listContacts(req.user, req.query)));
export const addContact = asyncHandler(async (req, res) => res.status(201).json({ contact: await createContact(req.user, req.body) }));
export const getContactById = asyncHandler(async (req, res) => res.json({ contact: await getContact(req.user, req.params.id) }));
export const patchContact = asyncHandler(async (req, res) => res.json({ contact: await updateContact(req.user, req.params.id, req.body) }));
export const removeContact = asyncHandler(async (req, res) => { await deleteContact(req.user, req.params.id); res.status(204).send(); });
