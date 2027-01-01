import * as model from '../models/library.model.js';
import { HttpError } from '../utils/http-error.js';
import type { LibraryBookInput } from '../models/library.model.js';

export async function getLibraryBooks(schoolId: string, search: string, includeInactive: boolean) {
  return model.listLibraryBooks(schoolId, search, includeInactive);
}
export async function getLibraryLoans(schoolId: string, status: 'all' | 'checked_out' | 'overdue' | 'returned', search: string) {
  return model.listLibraryLoans(schoolId, status, search);
}
export async function addLibraryBook(schoolId: string, actorId: string, input: LibraryBookInput) {
  const normalized = normalizeBook(input);
  try { return await model.createLibraryBook(schoolId, actorId, normalized); }
  catch (error) { if (isUniqueViolation(error)) throw new HttpError(409, 'A book with this ISBN is already in the catalog.'); throw error; }
}
export async function editLibraryBook(schoolId: string, actorId: string, bookId: string, input: Partial<LibraryBookInput>) {
  const normalized = normalizeBook(input);
  try { return await model.updateLibraryBook(schoolId, actorId, bookId, normalized); }
  catch (error) { if (isUniqueViolation(error)) throw new HttpError(409, 'A book with this ISBN is already in the catalog.'); throw error; }
}
export function checkoutLibraryBook(schoolId: string, actorId: string, input: { book_id: string; student_id: string; due_date: string; notes?: string | null | undefined }) {
  if (input.due_date < new Date().toISOString().slice(0, 10)) throw new HttpError(400, 'The due date must be today or later.');
  return model.issueLibraryBook(schoolId, actorId, input);
}
export function checkinLibraryBook(schoolId: string, actorId: string, loanId: string) {
  return model.returnLibraryBook(schoolId, actorId, loanId);
}
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
function normalizeBook<T extends Partial<LibraryBookInput>>(input: T): T {
  const result = { ...input } as T & Record<string, unknown>;
  for (const field of ['isbn', 'publisher', 'category', 'shelf_location'] as const) {
    const value = result[field];
    if (typeof value === 'string') result[field] = value.trim() || null;
  }
  return result;
}
