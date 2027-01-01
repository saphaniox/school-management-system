export const otherOptionValue = '__custom_other__:';

export function normalizeOtherOptionValue(value: string): string {
  if (value === otherOptionValue) return '';
  return value.startsWith(otherOptionValue) ? value.slice(otherOptionValue.length) : value;
}
