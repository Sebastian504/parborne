/**
 * Keeps the ghosts on the profile off each other (FR-37.4): one that would cover another moves a
 * row up, or down where there is no room above. Pure: all in pixels.
 */
export interface Stacked {
  key: string;
  /** Where it stands on the road */
  x: number;
  y: number;
  /** How far it reaches to each side of `x`, its name included */
  left: number;
  right: number;
}

/**
 * The rows each one is lifted by, negative for below the road. Those earlier in the list choose
 * first. `was` holds the rows of a moment ago: one keeps its row while that is free, so that the
 * stack does not reshuffle as they move.
 */
export function stackRows(
  items: readonly Stacked[],
  row: number,
  height: number,
  was: ReadonlyMap<string, number> = new Map(),
): Map<string, number> {
  const rows = new Map<string, number>();
  const placed: { from: number; to: number; y: number }[] = [];
  for (const item of items) {
    const from = item.x - item.left;
    const to = item.x + item.right;
    const free = (k: number) =>
      placed.every(
        (p) => p.to <= from || p.from >= to || Math.abs(p.y - (item.y - k * row)) >= row,
      );
    // inside the box: a row above the road needs room for the whole figure
    const up = Math.max(0, Math.floor((item.y - row) / row));
    const down = Math.max(0, Math.floor((height - item.y) / row));
    const choices = [
      ...(was.has(item.key) ? [was.get(item.key)!] : []),
      ...Array.from({ length: up + 1 }, (_, k) => k),
      ...Array.from({ length: down }, (_, k) => -(k + 1)),
    ];
    const k = choices.find((c) => c <= up && c >= -down && free(c)) ?? 0;
    rows.set(item.key, k);
    placed.push({ from, to, y: item.y - k * row });
  }
  return rows;
}
