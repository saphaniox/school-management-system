export function displayRole(role: string): string {
  return role === 'school_owner' ? 'School Director' : role.replace(/_/g, ' ');
}
