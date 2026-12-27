export const roles = [
  'school_owner',
  'school_admin',
  'headteacher',
  'bursar',
  'teacher',
  'parent',
  'student',
] as const;

export type Role = (typeof roles)[number];

export const adminRoles: Role[] = ['school_owner', 'school_admin'];
export const academicAdminRoles: Role[] = [...adminRoles, 'headteacher'];
export const studentWriterRoles: Role[] = [...academicAdminRoles, 'bursar'];
export const financeWriterRoles: Role[] = [...adminRoles, 'bursar'];
export const teacherWriterRoles: Role[] = [...academicAdminRoles, 'teacher'];
export const staffAccountRoles = ['school_admin', 'headteacher', 'bursar', 'teacher'] as const;
