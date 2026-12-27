import type { School } from './models';

const defaultBands = [
  { label: 'A', min_percent: 80 },
  { label: 'B', min_percent: 70 },
  { label: 'C', min_percent: 60 },
  { label: 'D', min_percent: 50 },
  { label: 'F', min_percent: 0 },
];

export function gradeFor(percent: number, school: Pick<School, 'grading_scale' | 'grading_bands'> | null) {
  if (school?.grading_scale === 'percentage') return `${Math.round(percent)}%`;
  if (school?.grading_scale === 'numeric') return String(Math.round(percent));
  const bands = school?.grading_bands?.length ? school.grading_bands : defaultBands;
  return [...bands]
    .sort((a, b) => b.min_percent - a.min_percent)
    .find((band) => percent >= band.min_percent)?.label ?? '—';
}
