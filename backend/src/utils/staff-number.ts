export function nextStaffNumber(highestStaffNumber?: string | null): string {
  const match = highestStaffNumber?.match(/^STF-(\d+)$/i);
  const existingNumber = match?.[1];
  const nextNumber = existingNumber ? BigInt(existingNumber) + 1n : 1n;
  return `STF-${nextNumber.toString().padStart(4, '0')}`;
}

export function canEditStaffNumber(role: string): boolean {
  return role === 'school_owner' || role === 'school_admin';
}
