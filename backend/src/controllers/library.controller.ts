import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import * as service from '../services/library.service.js';
import { libraryBookSchema, libraryBookUpdateSchema, libraryFinePaymentSchema, libraryIssueSchema, libraryReservationSchema, librarySearchSchema, librarySettingsSchema } from '../validators/library.validators.js';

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
export const settings: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  if (req.method === 'GET') { res.json(await service.getLibrarySettings(req.user.school_id)); return; }
  res.json(await service.setLibrarySettings(req.user.school_id, req.user.id, librarySettingsSchema.parse(req.body)));
};
export const renew: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid loan ID.');
  res.json(await service.renewLibraryBook(req.user.school_id, req.user.id, id));
};
export const reservations: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const ids = ['parent', 'student'].includes(req.user.role) ? await service.reservationStudentIds(req.user.school_id, req.user.id) : undefined;
  res.json(await service.listReservations(req.user.school_id, ids));
};
export const createReservation: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const input = libraryReservationSchema.parse(req.body);
  if (['parent', 'student'].includes(req.user.role)) {
    const linkedIds = await service.reservationStudentIds(req.user.school_id, req.user.id);
    if (!linkedIds.includes(input.student_id)) throw new HttpError(403, 'You can only reserve a book for a student linked to your account.');
  }
  res.status(201).json(await service.reserveBook(req.user.school_id, req.user.id, input.book_id, input.student_id));
};
export const cancelReservation: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid reservation ID.');
  const ids = ['parent', 'student'].includes(req.user.role) ? await service.reservationStudentIds(req.user.school_id, req.user.id) : undefined;
  res.json(await service.cancelReservation(req.user.school_id, req.user.id, id, ids));
};
export const payFine: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid loan ID.');
  const body = libraryFinePaymentSchema.parse(req.body);
  res.json(await service.payFine(req.user.school_id, req.user.id, id, body.amount));
};
