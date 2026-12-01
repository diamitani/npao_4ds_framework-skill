import {
  BLOCK_SIZES,
  CAPACITY_RATIO,
  NPAO_ORDER,
  type BlockSize,
  type InputTask,
  type NpaoClass,
  type OverflowItem,
  type Plan,
  type PlannedBlock,
  type TimeSlot,
} from "./types.js";

export function slotMinutes(slot: TimeSlot): number {
  return (Date.parse(slot.end) - Date.parse(slot.start)) / 60_000;
}

export function totalFreeMinutes(slots: TimeSlot[]): number {
  return slots.reduce((sum, slot) => sum + Math.max(0, slotMinutes(slot)), 0);
}

export function usableCapacity(freeMinutes: number): {
  usableMinutes: number;
  bufferMinutes: number;
} {
  const free = Math.max(0, freeMinutes);
  const usableMinutes = Math.floor(free * CAPACITY_RATIO);
  return { usableMinutes, bufferMinutes: free - usableMinutes };
}

/**
 * Split a duration into standard 15/30/60/120 minute blocks.
 * Prefer larger blocks. Minutes are rounded to the nearest 15, with a
 * minimum of 15 when the input is positive (tiny tasks are batched up).
 */
export function splitIntoStandardBlocks(totalMinutes: number): BlockSize[] {
  if (totalMinutes <= 0) return [];
  let remaining = Math.round(totalMinutes / 15) * 15;
  if (remaining === 0) remaining = 15;
  const blocks: BlockSize[] = [];
  for (const size of BLOCK_SIZES) {
    while (remaining >= size) {
      blocks.push(size);
      remaining -= size;
    }
  }
  return blocks;
}

export function sortByNpao<T extends { class: NpaoClass }>(items: T[]): T[] {
  const rank = Object.fromEntries(NPAO_ORDER.map((c, i) => [c, i])) as Record<
    NpaoClass,
    number
  >;
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank[a.item.class] - rank[b.item.class] || a.index - b.index)
    .map(({ item }) => item);
}

export function makeBlockId(startIso: string, sequence: number): string {
  const ymd = new Date(startIso).toISOString().slice(0, 10).replace(/-/g, "");
  return `NPAO-${ymd}-${String(sequence).padStart(2, "0")}`;
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}

function cloneSlots(slots: TimeSlot[]): TimeSlot[] {
  return slots
    .filter((s) => slotMinutes(s) > 0)
    .map((s) => ({ start: s.start, end: s.end }))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

/** Find the earliest slot that can hold `durationMin` contiguous minutes. */
export function findContiguousSlot(
  slots: TimeSlot[],
  durationMin: number
): number {
  return slots.findIndex((slot) => slotMinutes(slot) >= durationMin - 1e-9);
}

function consumeSlot(slots: TimeSlot[], index: number, durationMin: number): TimeSlot {
  const slot = slots[index];
  const start = slot.start;
  const end = addMinutes(start, durationMin);
  const leftover = slotMinutes({ start: end, end: slot.end });
  if (leftover > 0.5) {
    slots[index] = { start: end, end: slot.end };
  } else {
    slots.splice(index, 1);
  }
  return { start, end };
}

interface Expandable {
  name: string;
  class: NpaoClass;
  durationMin: BlockSize;
  goalId?: string;
  description?: string;
}

export function expandTasks(tasks: InputTask[]): Expandable[] {
  const expanded: Expandable[] = [];
  for (const task of tasks) {
    const npaoClass: NpaoClass = task.class ?? "P";
    const parts: BlockSize[] =
      task.blocks && task.blocks.length > 0
        ? task.blocks
        : splitIntoStandardBlocks(task.durationMin ?? 0);
    if (parts.length === 0) continue;
    parts.forEach((durationMin, i) => {
      expanded.push({
        name: parts.length === 1 ? task.name : `${task.name} (${i + 1})`,
        class: npaoClass,
        durationMin,
        goalId: task.goalId,
        description: task.description,
      });
    });
  }
  return sortByNpao(expanded);
}

export interface PlanInput {
  tasks: InputTask[];
  freeSlots: TimeSlot[];
  interviewId?: string;
  planId?: string;
  now?: string;
}

export function buildPlan(input: PlanInput): Plan {
  const freeMinutes = totalFreeMinutes(input.freeSlots);
  const { usableMinutes, bufferMinutes } = usableCapacity(freeMinutes);
  const slots = cloneSlots(input.freeSlots);
  const expanded = expandTasks(input.tasks);

  const blocks: PlannedBlock[] = [];
  const overflow: OverflowItem[] = [];
  const seqByDay = new Map<string, number>();
  let allocated = 0;

  const flags: string[] = [];
  const anxietyOpen = expanded.filter((t) => t.class === "A").length;
  if (anxietyOpen > 0) {
    flags.push(`${anxietyOpen} anxiety task(s) scheduled before priority work`);
  }

  for (const task of expanded) {
    if (allocated + task.durationMin > usableMinutes) {
      overflow.push({
        name: task.name,
        class: task.class,
        durationMin: task.durationMin,
        reason: "exceeds_80_percent_capacity",
      });
      continue;
    }
    const index = findContiguousSlot(slots, task.durationMin);
    if (index === -1) {
      overflow.push({
        name: task.name,
        class: task.class,
        durationMin: task.durationMin,
        reason: "no_contiguous_slot",
      });
      continue;
    }
    const placed = consumeSlot(slots, index, task.durationMin);
    const day = placed.start.slice(0, 10);
    const seq = (seqByDay.get(day) ?? 0) + 1;
    seqByDay.set(day, seq);
    blocks.push({
      id: makeBlockId(placed.start, seq),
      name: task.name,
      class: task.class,
      durationMin: task.durationMin,
      start: placed.start,
      end: placed.end,
      goalId: task.goalId,
      description: task.description,
    });
    allocated += task.durationMin;
  }

  const createdAt = input.now ?? new Date().toISOString();
  return {
    id: input.planId ?? `plan-${createdAt.replace(/[^0-9]/g, "").slice(0, 14)}`,
    interviewId: input.interviewId,
    status: "draft",
    freeMinutes,
    usableMinutes,
    bufferMinutes,
    blocks,
    overflow,
    flags,
    createdAt,
  };
}
