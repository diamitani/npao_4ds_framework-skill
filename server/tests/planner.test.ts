import { describe, expect, it } from "vitest";
import {
  buildPlan,
  findContiguousSlot,
  makeBlockId,
  sortByNpao,
  splitIntoStandardBlocks,
  totalFreeMinutes,
  usableCapacity,
} from "../src/planner.js";
import type { InputTask, TimeSlot } from "../src/types.js";

const t = (start: string, end: string): TimeSlot => ({ start, end });

// A Monday in UTC used as a stable fixture.
const day = "2026-12-07";
const slot = (h: number, minutes: number, durationMin: number): TimeSlot => {
  const start = new Date(`${day}T${String(h).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00.000Z`);
  const end = new Date(start.getTime() + durationMin * 60_000);
  return { start: start.toISOString(), end: end.toISOString() };
};

describe("usableCapacity", () => {
  it("reserves 20% of free time as buffer", () => {
    expect(usableCapacity(100)).toEqual({ usableMinutes: 80, bufferMinutes: 20 });
    expect(usableCapacity(200)).toEqual({ usableMinutes: 160, bufferMinutes: 40 });
  });

  it("floors usable minutes and never goes negative", () => {
    expect(usableCapacity(10)).toEqual({ usableMinutes: 8, bufferMinutes: 2 });
    expect(usableCapacity(0)).toEqual({ usableMinutes: 0, bufferMinutes: 0 });
    expect(usableCapacity(-5)).toEqual({ usableMinutes: 0, bufferMinutes: 0 });
  });
});

describe("splitIntoStandardBlocks", () => {
  it("keeps standard sizes intact", () => {
    expect(splitIntoStandardBlocks(15)).toEqual([15]);
    expect(splitIntoStandardBlocks(30)).toEqual([30]);
    expect(splitIntoStandardBlocks(60)).toEqual([60]);
    expect(splitIntoStandardBlocks(120)).toEqual([120]);
  });

  it("prefers larger blocks when splitting a weekly allocation", () => {
    expect(splitIntoStandardBlocks(120)).toEqual([120]);
    expect(splitIntoStandardBlocks(180)).toEqual([120, 60]);
    expect(splitIntoStandardBlocks(90)).toEqual([60, 30]);
    expect(splitIntoStandardBlocks(75)).toEqual([60, 15]);
    expect(splitIntoStandardBlocks(45)).toEqual([30, 15]);
  });

  it("rounds to the nearest 15 and batches tiny work up to 15", () => {
    expect(splitIntoStandardBlocks(0)).toEqual([]);
    expect(splitIntoStandardBlocks(7)).toEqual([15]);
    expect(splitIntoStandardBlocks(22)).toEqual([15]);
    expect(splitIntoStandardBlocks(23)).toEqual([30]);
  });
});

describe("sortByNpao", () => {
  it("orders Necessity, then Anxiety, then Priority, then Opportunity", () => {
    const sorted = sortByNpao([
      { class: "P", name: "p1" },
      { class: "O", name: "o1" },
      { class: "N", name: "n1" },
      { class: "A", name: "a1" },
      { class: "P", name: "p2" },
      { class: "N", name: "n2" },
    ]);
    expect(sorted.map((t) => t.name)).toEqual(["n1", "n2", "a1", "p1", "p2", "o1"]);
  });
});

describe("findContiguousSlot / deep work placement", () => {
  it("requires 120 contiguous minutes and will not span a gap", () => {
    const slots = [slot(9, 0, 60), slot(11, 0, 60)];
    expect(findContiguousSlot(slots, 120)).toBe(-1);
    expect(findContiguousSlot(slots, 60)).toBe(0);
  });

  it("places 120 minutes into a single 150-minute opening", () => {
    const slots = [slot(9, 0, 150)];
    expect(findContiguousSlot(slots, 120)).toBe(0);
  });
});

describe("buildPlan", () => {
  it("places N before A before P before O into earliest valid slots", () => {
    const tasks: InputTask[] = [
      { name: "Explore newsletter", class: "O", durationMin: 30 },
      { name: "Draft homepage", class: "P", durationMin: 60 },
      { name: "Book dentist", class: "A", durationMin: 15 },
      { name: "Renew domain", class: "N", durationMin: 15 },
    ];
    const plan = buildPlan({
      tasks,
      freeSlots: [slot(9, 0, 240)],
      now: `${day}T08:00:00.000Z`,
    });
    expect(plan.status).toBe("draft");
    expect(plan.blocks.map((b) => b.name)).toEqual([
      "Renew domain",
      "Book dentist",
      "Draft homepage",
      "Explore newsletter",
    ]);
    expect(plan.blocks[0].start).toBe(slot(9, 0, 15).start);
    expect(plan.blocks[1].start).toBe(slot(9, 15, 15).start);
    expect(plan.blocks[2].durationMin).toBe(60);
  });

  it("stops at 80% of free time and reports overflow", () => {
    // 200 free minutes → 160 usable. Four 60-minute tasks = 240 requested.
    const tasks: InputTask[] = [
      { name: "N1", class: "N", durationMin: 60 },
      { name: "A1", class: "A", durationMin: 60 },
      { name: "P1", class: "P", durationMin: 60 },
      { name: "O1", class: "O", durationMin: 60 },
    ];
    const plan = buildPlan({
      tasks,
      freeSlots: [slot(9, 0, 200)],
    });
    expect(plan.freeMinutes).toBe(200);
    expect(plan.usableMinutes).toBe(160);
    expect(plan.bufferMinutes).toBe(40);
    expect(plan.blocks.map((b) => b.name)).toEqual(["N1", "A1"]);
    // 120 placed, next 60 would be 180 > 160, so P and O overflow on capacity
    expect(plan.overflow.map((o) => o.name)).toEqual(["P1", "O1"]);
    expect(plan.overflow.every((o) => o.reason === "exceeds_80_percent_capacity")).toBe(true);
    expect(plan.blocks.reduce((s, b) => s + b.durationMin, 0)).toBe(120);
  });

  it("overflows a deep-work block when no contiguous slot exists, even if total free time is enough", () => {
    const plan = buildPlan({
      tasks: [{ name: "Deep feature work", class: "P", durationMin: 120 }],
      freeSlots: [slot(9, 0, 90), slot(11, 0, 90)],
    });
    expect(plan.blocks).toHaveLength(0);
    expect(plan.overflow).toEqual([
      {
        name: "Deep feature work",
        class: "P",
        durationMin: 120,
        reason: "no_contiguous_slot",
      },
    ]);
    expect(plan.freeMinutes).toBe(180);
    expect(plan.usableMinutes).toBe(144);
  });

  it("splits a 2-hour goal allocation into standard blocks that still fit", () => {
    const plan = buildPlan({
      tasks: [{ name: "Update my site", class: "P", durationMin: 180 }],
      freeSlots: [slot(9, 0, 300)],
    });
    expect(plan.blocks.map((b) => [b.name, b.durationMin])).toEqual([
      ["Update my site (1)", 120],
      ["Update my site (2)", 60],
    ]);
  });

  it("assigns shared NPAO-YYYYMMDD-## IDs in start order for the day", () => {
    const plan = buildPlan({
      tasks: [
        { name: "A", class: "N", durationMin: 15 },
        { name: "B", class: "N", durationMin: 15 },
      ],
      freeSlots: [slot(9, 0, 60)],
    });
    expect(plan.blocks[0].id).toBe(makeBlockId(plan.blocks[0].start, 1));
    expect(plan.blocks[1].id).toBe(makeBlockId(plan.blocks[1].start, 2));
    expect(plan.blocks[0].id).toMatch(/^NPAO-20261207-01$/);
    expect(plan.blocks[1].id).toMatch(/^NPAO-20261207-02$/);
  });

  it("left-packs into the earliest slot and leaves unused tail time as buffer", () => {
    const plan = buildPlan({
      tasks: [{ name: "Quick hit", class: "N", durationMin: 15 }],
      freeSlots: [slot(9, 0, 100)],
    });
    expect(plan.usableMinutes).toBe(80);
    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0].end).toBe(slot(9, 15, 0).start);
    expect(plan.overflow).toHaveLength(0);
  });
});
