const tenantDatabasePattern = /^school_(?:[a-z0-9_]{1,20}_)?[a-f0-9]{32}$/;

export function createTenantDatabaseName(schoolName: string, schoolId: string) {
  const compactId = schoolId.replace(/-/g, '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(compactId)) throw new Error('Invalid school ID for tenant database name.');

  const slug = schoolName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20)
    .replace(/_+$/g, '') || 'school';

  return `school_${slug}_${compactId}`;
}

export function tenantDatabaseNameMatchesId(databaseName: string, schoolId: string) {
  const compactId = schoolId.replace(/-/g, '').toLowerCase();
  return tenantDatabasePattern.test(databaseName) && databaseName.endsWith(compactId);
}

export function tenantDatabaseIdSuffix(databaseName: string) {
  if (!tenantDatabasePattern.test(databaseName)) return undefined;
  return databaseName.slice(-32);
}
