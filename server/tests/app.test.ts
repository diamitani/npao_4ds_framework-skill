import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";

describe("app boots without OAuth credentials", () => {
  it("serves /health", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: "npao-agent" });
  });

  it("runs interview → plan → approve → ics/csv write end to end", async () => {
    const started = await app.request("/v1/interviews", { method: "POST" });
    expect(started.status).toBe(201);
    const interview = (await started.json()) as { id: string; step: string };
    expect(interview.step).toBe("goals");

    const answered = await app.request(`/v1/interviews/${interview.id}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Update my site" }),
    });
    expect(answered.status).toBe(200);

    const created = await app.request("/v1/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        interviewId: interview.id,
        classify: false,
        freeSlots: [
          { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T19:00:00.000Z" },
        ],
        tasks: [
          {
            name: "Update my site",
            class: "P",
            durationMin: 120,
            goalId: interview.id,
          },
        ],
      }),
    });
    expect(created.status).toBe(201);
    const plan = (await created.json()) as {
      id: string;
      status: string;
      usableMinutes: number;
      blocks: Array<{ id: string; name: string; durationMin: number }>;
    };
    expect(plan.status).toBe("draft");
    expect(plan.usableMinutes).toBe(192);
    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0].durationMin).toBe(120);

    const approved = await app.request(`/v1/plans/${plan.id}/approve`, { method: "POST" });
    expect(approved.status).toBe(200);

    const written = await app.request(`/v1/plans/${plan.id}/write`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendar: "ics", pm: "csv" }),
    });
    expect(written.status).toBe(200);
    const result = (await written.json()) as {
      calendar: Array<{ ics?: string; blockId: string }>;
      pm: Array<{ body?: string; taskId: string }>;
    };
    expect(result.calendar[0].ics).toMatch(/BEGIN:VCALENDAR/);
    expect(result.calendar[0].ics).toMatch(/Update my site/);
    expect(result.pm[0].body).toMatch(/Update my site/);
    expect(result.calendar[0].blockId).toBe(result.pm[0].taskId);
  });
});
