import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import * as service from '../services/library.service.js';
import { libraryBookSchema, libraryBookUpdateSchema, libraryIssueSchema, librarySearchSchema } from '../validators/library.validators.js';

export const books: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const query = librarySearchSchema.parse(req.query);
  res.json(await service.getLibraryBooks(req.user.school_id, query.search, query.include_inactive === 'true'));
};
export const loans: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const query = librarySearchSchema.parse(req.query);
  res.json(await service.getLibraryLoans(req.user.school_id, query.status, query.search));
};
export const createBook: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.status(201).json(await service.addLibraryBook(req.user.school_id, req.user.id, libraryBookSchema.parse(req.body)));
};
export const updateBook: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid book ID.');
  res.json(await service.editLibraryBook(req.user.school_id, req.user.id, id, libraryBookUpdateSchema.parse(req.body) as Partial<import('../models/library.model.js').LibraryBookInput>));
};
export const checkout: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.status(201).json(await service.checkoutLibraryBook(req.user.school_id, req.user.id, libraryIssueSchema.parse(req.body)));
};
export const checkin: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid loan ID.');
  res.json(await service.checkinLibraryBook(req.user.school_id, req.user.id, id));
};
