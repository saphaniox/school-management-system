import { queryTenant, withTenantTransaction } from '../database/tenant-pools.js';

export async function listAuditHistory(page: number, limit: number) {
  const result = await queryTenant<{
    id: string; action: string; entity: string; entity_id: string | null;
    created_at: string; actor_name: string | null; actor_email: string | null;
  }>(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.created_at,
            u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
    [limit, (page - 1) * limit]
  );
  const count = await queryTenant<{ total: string }>('SELECT count(*)::text AS total FROM audit_logs');
  return { items: result.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize: limit };
}

export async function clearAuditHistory() {
  const result = await queryTenant('DELETE FROM audit_logs');
  return result.rowCount ?? 0;
}

const exportTables = [
  'schools', 'users', 'staff', 'classes', 'students', 'academic_terms', 'subjects',
  'attendance', 'exams', 'marks', 'fee_structures', 'tax_rates', 'invoices', 'payments',
  'announcements', 'staff_invitations', 'student_portal_access', 'student_portal_invitations',
  'student_lifecycle_events', 'school_events', 'class_timetable_entries', 'library_books', 'library_loans',
  'library_settings', 'library_reservations', 'admission_applications', 'admission_application_documents', 'student_messages',
  'audit_logs', 'stored_files',
] as const;

export async function exportTenantSchoolData() {
  return withTenantTransaction(async (client) => {
    const exported: Record<string, unknown[]> = {};
    for (const table of exportTables) {
      const result = table === 'users'
        ? await client.query('SELECT id, school_id, email, full_name, phone, role, disabled_at, must_change_password, preferred_language, created_at FROM users ORDER BY created_at')
        : table === 'staff_invitations'
          ? await client.query('SELECT id, school_id, staff_id, email, role, expires_at, created_by, accepted_at, created_at FROM staff_invitations ORDER BY created_at')
          : table === 'student_portal_invitations'
            ? await client.query('SELECT id, school_id, student_id, email, full_name, role, relationship, guardian_authorized, created_by, expires_at, accepted_at, created_at FROM student_portal_invitations ORDER BY created_at')
            : await client.query(`SELECT * FROM ${table} ORDER BY created_at NULLS LAST`);
      exported[table] = result.rows;
    }
    return exported;
  });
}
