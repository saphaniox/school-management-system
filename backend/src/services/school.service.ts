import { HttpError } from '../utils/http-error.js';
import { getDashboard, updateSchool } from '../models/school.model.js';
import { updateTenantDirectoryMetadata } from '../database/tenant-registry.model.js';
import { currentTenantContext } from '../database/tenant-context.js';
import { clearAuditHistory, exportTenantSchoolData, listAuditHistory } from '../models/school-data.model.js';
import { listSchoolSupportRequests } from './support-requests.service.js';

export async function saveSchool(
  schoolId: string,
  actorId: string,
  payload: Record<string, unknown>
) {
  if (Object.keys(payload).length === 0) throw new HttpError(400, 'No changes were provided.');
  const school = await updateSchool(schoolId, actorId, payload);
  if (!school) throw new HttpError(404, 'School not found.');
  const tenant = currentTenantContext();
  if (!tenant) throw new Error('Updating school directory metadata requires a tenant context.');
  await updateTenantDirectoryMetadata(schoolId, {
    ...school,
  });
  return school;
}

export function getSchoolDashboard(schoolId: string, date: string | null, actorRole: string, actorId: string) {
  return getDashboard(schoolId, date, actorRole, actorId);
}

export function getSchoolAuditHistory(page: number, limit: number) {
  return listAuditHistory(page, limit);
}

export function clearSchoolAuditHistory() {
  return clearAuditHistory();
}

export async function getSchoolDataExport(schoolId: string, userId: string) {
  const [records, supportRequests] = await Promise.all([
    exportTenantSchoolData(),
    listSchoolSupportRequests({ schoolId, userId, canSeeSchoolQueue: true }),
  ]);
  return { exported_at: new Date().toISOString(), school_id: schoolId, data: { ...records, support_requests: supportRequests } };
}
