export function schoolInitials(schoolName: string): string {
  const words = schoolName.split(/\s+/);
  return words.map((word) => word.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? '').join('') || 'S';
}

export function formatStudentId(prefix: string, sequence: bigint): string {
  return `${prefix}${sequence.toString().padStart(4, '0')}`;
}
