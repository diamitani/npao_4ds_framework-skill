import type { TimeSlot } from "./types.js";

/** Subtract busy intervals from working windows to produce free slots. */
export function busyToFree(windows: TimeSlot[], busy: TimeSlot[]): TimeSlot[] {
  const free: TimeSlot[] = [];
  const busySorted = [...busy]
    .map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  for (const window of windows) {
    let cursor = Date.parse(window.start);
    const windowEnd = Date.parse(window.end);
    for (const b of busySorted) {
      const start = Math.max(cursor, b.start);
      const end = Math.min(windowEnd, b.end);
      if (end <= start) continue;
      if (b.start > cursor) {
        free.push({ start: new Date(cursor).toISOString(), end: new Date(b.start).toISOString() });
      }
      cursor = Math.max(cursor, b.end);
      if (cursor >= windowEnd) break;
    }
    if (cursor < windowEnd) {
      free.push({ start: new Date(cursor).toISOString(), end: new Date(windowEnd).toISOString() });
    }
  }
  return free.filter((s) => Date.parse(s.end) - Date.parse(s.start) >= 60_000);
}
