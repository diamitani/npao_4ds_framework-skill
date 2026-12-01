import { describe, expect, it } from "vitest";
import { IcsCalendarAdapter } from "../src/adapters/calendar/ics.js";
import { CsvPmAdapter, MarkdownPmAdapter, toCsv, toMarkdown } from "../src/adapters/pm/fallback.js";
import { classifyHeuristic } from "../src/classify.js";
import { busyToFree } from "../src/freebusy.js";
import { applyAnswer, parseAllocations, startInterview } from "../src/interview.js";
import { buildPlan } from "../src/planner.js";
import { weeklyReview } from "../src/review.js";
import { HttpError } from "../src/store.js";
import { approvePlan, writeApprovedPlan } from "../src/write.js";

describe("interview state machine", () => {
  it("walks goals → commitments → investment → resources → allocations → complete", () => {
    let session = startInterview();
    expect(session.step).toBe("goals");
    expect(session.question).toMatch(/accomplish/i);

    session = applyAnswer(session, { text: "Update my site\nWrite a book" });
    expect(session.step).toBe("commitments");
    expect(session.goals.map((g) => g.name)).toEqual(["Update my site", "Write a book"]);

    session = applyAnswer(session, { text: "Day job 9–5, school pickup at 3:30" });
    expect(session.step).toBe("investment");
    expect(session.commitments).toMatch(/Day job/);

    session = applyAnswer(session, { text: "6 hours per week for the next 30 days" });
    expect(session.step).toBe("resources");
    expect(session.investment.hoursPerWeek).toBe(6);

    session = applyAnswer(session, { text: "Google Calendar and Asana" });
    expect(session.step).toBe("allocations");

    session = applyAnswer(session, {
      text: "Update my site: 2 hours/week, Write a book: 3 hours/week",
    });
    expect(session.step).toBe("complete");
    expect(session.goals.find((g) => g.name === "Update my site")?.weeklyMinutes).toBe(120);
    expect(session.goals.find((g) => g.name === "Write a book")?.weeklyMinutes).toBe(180);
  });

  it("parses allocation lines independently of goal order", () => {
    const goals = [
      { id: "g1", name: "Update my site" },
      { id: "g2", name: "Write a book" },
    ];
    const rows = parseAllocations("Write a book: 90 minutes per week", goals);
    expect(rows[0].weeklyMinutes).toBe(90);
    expect(rows[0].goal.id).toBe("g2");
  });
});

describe("classifyHeuristic", () => {
  it("uses NPAO signals", () => {
    expect(classifyHeuristic({ name: "I must renew the domain, it is a blocker" })).toBe("N");
    expect(classifyHeuristic({ name: "I won't have peace until I book that appointment" })).toBe("A");
    expect(classifyHeuristic({ name: "Ship the core launch milestone" })).toBe("P");
    expect(classifyHeuristic({ name: "I could explore a newsletter, nice to have" })).toBe("O");
  });
});

describe("busyToFree", () => {
  it("subtracts busy meetings from a work window", () => {
    const free = busyToFree(
      [{ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T12:00:00.000Z" }],
      [{ start: "2026-12-07T10:00:00.000Z", end: "2026-12-07T10:30:00.000Z" }]
    );
    expect(free).toEqual([
      { start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:00:00.000Z" },
      { start: "2026-12-07T10:30:00.000Z", end: "2026-12-07T12:00:00.000Z" },
    ]);
  });
});

describe("approval gate and linked writes", () => {
  const draft = () =>
    buildPlan({
      tasks: [{ name: "Renew domain", class: "N", durationMin: 15 }],
      freeSlots: [{ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T12:00:00.000Z" }],
      planId: "plan-test",
    });

  it("refuses to write a draft plan", async () => {
    const plan = draft();
    await expect(
      writeApprovedPlan(plan, { calendar: new IcsCalendarAdapter(), pm: new MarkdownPmAdapter() })
    ).rejects.toBeInstanceOf(HttpError);
  });

  it("writes an approved plan with matching IDs, names, durations, and cross-links", async () => {
    const approved = approvePlan(draft(), "2026-12-07T08:00:00.000Z");
    expect(approved.status).toBe("approved");
    const calendar = new IcsCalendarAdapter();
    const pm = new CsvPmAdapter();
    const result = await writeApprovedPlan(approved, { calendar, pm });
    expect(result.calendar).toHaveLength(1);
    expect(result.pm).toHaveLength(1);
    expect(result.pm[0].taskId).toBe(approved.blocks[0].id);
    expect(result.calendar[0].eventId).toBe(approved.blocks[0].id);
    expect(result.calendar[0].ics).toMatch(/SUMMARY:Renew domain/);
    expect(result.calendar[0].ics).toMatch(/NPAO-20261207-01/);
    expect(result.pm[0].body).toMatch(/NPAO-20261207-01/);
    expect(toMarkdown(approved.blocks)).toMatch(/Renew domain/);
    expect(toCsv(approved.blocks)).toMatch(/Renew domain/);
  });

  it("does not re-approve a plan that was already written", () => {
    const written = { ...approvePlan(draft()), status: "written" as const };
    expect(() => approvePlan(written)).toThrow(HttpError);
  });
});

describe("weekly review", () => {
  it("escalates stale anxieties and flags delayed priorities", () => {
    const previous = buildPlan({
      tasks: [
        { name: "Book dentist", class: "A", durationMin: 15 },
        { name: "Draft homepage", class: "P", durationMin: 60 },
      ],
      freeSlots: [{ start: "2026-11-30T09:00:00.000Z", end: "2026-11-30T12:00:00.000Z" }],
      planId: "week-1",
    });
    const next = weeklyReview({
      previous,
      slippedIds: previous.blocks.map((b) => b.id),
      freeSlots: [{ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T17:00:00.000Z" }],
      now: "2026-12-07T09:00:00.000Z",
    });
    expect(next.status).toBe("draft");
    expect(next.blocks[0].class).toBe("N"); // dentist escalated
    expect(next.flags.some((f) => /escalated from Anxiety to Necessity/.test(f))).toBe(true);
    expect(next.flags.some((f) => /milestone-risk: Draft homepage/.test(f))).toBe(true);
  });

  it("drops completed work and keeps overflow as carry-over", () => {
    const previous = buildPlan({
      tasks: [
        { name: "Done item", class: "N", durationMin: 15 },
        { name: "Still open", class: "P", durationMin: 60 },
      ],
      freeSlots: [{ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T09:20:00.000Z" }],
    });
    expect(previous.overflow.some((o) => o.name === "Still open")).toBe(true);
    const next = weeklyReview({
      previous,
      completedIds: [previous.blocks[0].id],
      freeSlots: [{ start: "2026-12-14T09:00:00.000Z", end: "2026-12-14T12:00:00.000Z" }],
      now: "2026-12-14T09:00:00.000Z",
    });
    expect(next.blocks.some((b) => b.name.startsWith("Still open"))).toBe(true);
    expect(next.blocks.some((b) => b.name.startsWith("Done item"))).toBe(false);
  });
});
