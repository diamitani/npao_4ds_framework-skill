import { buildPlan } from "./planner.js";
import type { InputTask, Plan, TimeSlot } from "./types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReviewInput {
  previous: Plan;
  completedIds?: string[];
  slippedIds?: string[];
  newTasks?: InputTask[];
  freeSlots: TimeSlot[];
  now?: string;
}

/**
 * Build a new draft plan for the next window from a weekly review.
 * Anxieties open more than 3 days escalate to Necessity.
 * Priorities pushed more than 2 consecutive days are flagged.
 */
export function weeklyReview(input: ReviewInput): Plan {
  const now = Date.parse(input.now ?? new Date().toISOString());
  const completed = new Set(input.completedIds ?? []);
  const slipped = new Set(
    (input.slippedIds ?? []).concat(
      input.previous.blocks.filter((b) => !completed.has(b.id)).map((b) => b.id)
    )
  );

  const flags: string[] = [];
  const carry: InputTask[] = [];

  for (const block of input.previous.blocks) {
    if (completed.has(block.id)) continue;
    if (!slipped.has(block.id)) continue;
    const ageDays = (now - Date.parse(block.start)) / DAY_MS;
    let nextClass = block.class;
    if (block.class === "A" && ageDays > 3) {
      nextClass = "N";
      flags.push(`${block.name} escalated from Anxiety to Necessity (open > 3 days)`);
    }
    if (block.class === "P" && ageDays > 2) {
      flags.push(`milestone-risk: ${block.name} (Priority pushed > 2 days)`);
    }
    carry.push({
      name: block.name.replace(/ \(\d+\)$/, ""),
      class: nextClass,
      durationMin: block.durationMin,
      goalId: block.goalId,
      description: block.description,
    });
  }

  for (const leftover of input.previous.overflow) {
    carry.push({
      name: leftover.name,
      class: leftover.class,
      durationMin: leftover.durationMin,
    });
  }

  const tasks = [...carry, ...(input.newTasks ?? [])];
  const plan = buildPlan({
    tasks,
    freeSlots: input.freeSlots,
    interviewId: input.previous.interviewId,
    now: input.now,
  });
  plan.flags = [...flags, ...plan.flags];
  return plan;
}
