import * as model from '../models/admissions.model.js';
import { HttpError } from '../utils/http-error.js';
import { promoteStudents as promote } from '../models/promotion.model.js';
export const getApplications = (schoolId: string, status: string, search: string) => model.listApplications(schoolId, status, search);
export async function submitApplication(schoolId: string, actorId: string, input: Record<string, unknown>) {
  try { return await model.createApplication(schoolId, actorId, input); }
  catch (error) { if (isUniqueViolation(error)) throw new HttpError(409, 'Could not assign a unique application number. Please try again.'); throw error; }
}
export const reviewApplication = (schoolId: string, actorId: string, id: string, status: string, notes: string | null) => model.updateApplication(schoolId, actorId, id, status, notes);
export const enrollApplication = (schoolId: string, actorId: string, id: string) => model.enrollApplication(schoolId, actorId, id);
export const attachApplicationDocument = (schoolId: string, actorId: string, id: string, fileId: string, type: string) => model.addApplicationDocument(schoolId, actorId, id, fileId, type);
export function promoteStudents(schoolId: string, actorId: string, ids: string[], target: string | null, graduate: boolean) {
  if (!graduate && !target) throw new HttpError(400, 'Choose a destination class.');
  return promote(schoolId, actorId, ids, target, graduate);
}
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
