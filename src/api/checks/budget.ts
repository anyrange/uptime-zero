/**
 * The monitors one run probes: the oldest due first, each costing its worst case of requests (the
 * first attempt and every retry), until the next one would not fit `budget`. It stops there rather
 * than skipping ahead, so cheaper monitors behind a costly one cannot keep it waiting.
 */
export function takeWithinBudget<T extends { readonly retries: number }>(
  due: ReadonlyArray<T>,
  budget: number,
): Array<T> {
  const taken: Array<T> = [];
  let spent = 0;
  for (const monitor of due) {
    const cost = 1 + monitor.retries;
    if (spent + cost > budget) {
      break;
    }
    spent += cost;
    taken.push(monitor);
  }
  return taken;
}
