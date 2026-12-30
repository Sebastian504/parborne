/**
 * The built-in routes the owner marks as race courses (FR-29.2): no significant downhill, no wall
 * that needs standing, and 2 to 120 minutes for a rider of 2.8 W/kg. Imported routes are never
 * scored.
 */
export const RACE_COURSES: readonly string[] = [
  'builtin:tokyo',
  'builtin:zurich-short',
  'builtin:auckland',
  'builtin:montreal',
  'builtin:porto',
  'builtin:albispass-from-z-rich',
  'builtin:col-de-la-madone',
  'builtin:kotor',
];

export type CalibrationKind = 'short' | 'long';

/**
 * The courses of the calibration races (FR-38.1): built-in routes that are ridden for a fixed time
 * and are longer than anyone gets in it. They are not in the index of built-in routes, so they
 * appear in no list, map, or coach link.
 */
export const CALIBRATION_COURSES = {
  short: { id: 'builtin:short-test', name: 'Short test', file: 'short-test.json', seconds: 180 },
  long: { id: 'builtin:long-test', name: 'Long test', file: 'long-test.json', seconds: 720 },
} as const;

/** Which calibration race is ridden on this course; undefined for any other route */
export const calibrationKindOf = (id: string): CalibrationKind | undefined =>
  (['short', 'long'] as const).find((k) => CALIBRATION_COURSES[k].id === id);
