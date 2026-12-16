/**
 * Neighbouring bays share a post, so markers are grouped by post to be drawn side by side
 * instead of on top of each other. `bays` is one unbroken run, in the order it is drawn.
 * Entry n is the post before bay n; the last entry is the post after the last bay.
 */
export function byPost<T>(bays: number[], on: (bay: number) => T[], isAfter: (bay: number, item: T) => boolean) {
  return Array.from({ length: bays.length + 1 }, (_, n) => [
    ...(n > 0 ? on(bays[n - 1]).filter((item) => isAfter(bays[n - 1], item)).map((item) => ({ item, bay: bays[n - 1] })) : []),
    ...(n < bays.length ? on(bays[n]).filter((item) => !isAfter(bays[n], item)).map((item) => ({ item, bay: bays[n] })) : []),
  ]);
}
