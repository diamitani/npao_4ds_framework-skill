import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { app as routes } from "../src/app.js";

/** Same dual-mount used by api/index.ts on Vercel. */
function mounted() {
  const app = new Hono();
  app.route("/", routes);
  app.route("/api", routes);
  return app;
}

describe("Vercel /api prefix mount", () => {
  it("serves health at /health and /api/health", async () => {
    const app = mounted();
    const a = await app.request("/health");
    const b = await app.request("/api/health");
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await a.json()).toEqual({ ok: true, service: "npao-agent" });
    expect(await b.json()).toEqual({ ok: true, service: "npao-agent" });
  });

  it("accepts interview and plan under /api as well", async () => {
    const app = mounted();
    const started = await app.request("/api/v1/interviews", { method: "POST" });
    expect(started.status).toBe(201);
    const interview = (await started.json()) as { id: string };
    const created = await app.request("/api/v1/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classify: false,
        freeSlots: [
          { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T19:00:00.000Z" },
        ],
        tasks: [{ name: "Update my site", class: "P", durationMin: 120 }],
      }),
    });
    expect(created.status).toBe(201);
    const plan = (await created.json()) as { status: string; blocks: unknown[] };
    expect(plan.status).toBe("draft");
    expect(plan.blocks).toHaveLength(1);
  });
});
