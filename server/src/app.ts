import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { classifyTasks } from "./classify.js";
import { applyAnswer, startInterview, type AnswerInput } from "./interview.js";
import { buildPlan } from "./planner.js";
import { weeklyReview } from "./review.js";
import { resolveCalendar, resolvePm } from "./resolve-adapters.js";
import { HttpError, store } from "./store.js";
import type { InputTask, TimeSlot } from "./types.js";
import { approvePlan, writeApprovedPlan } from "./write.js";

export const app = new Hono();

app.use("*", cors());

app.get("/", (c) =>
  c.json({
    ok: true,
    service: "npao-agent",
    health: "/health",
    docs: "https://github.com/diamitani/npao_4ds_framework-skill",
  })
);

app.get("/health", (c) => c.json({ ok: true, service: "npao-agent" }));

app.onError((err, c) => {
  const status = err instanceof HttpError ? err.status : 500;
  return c.json({ error: err.message }, status as ContentfulStatusCode);
});

app.post("/v1/interviews", async (c) => {
  const interview = store.saveInterview(startInterview());
  return c.json(interview, 201);
});

app.get("/v1/interviews/:id", (c) => {
  return c.json(store.getInterview(c.req.param("id")));
});

app.post("/v1/interviews/:id/answers", async (c) => {
  const interview = store.getInterview(c.req.param("id"));
  const body = (await c.req.json().catch(() => ({}))) as AnswerInput;
  const updated = store.saveInterview(applyAnswer(interview, body));
  return c.json(updated);
});

interface PlanRequest {
  interviewId?: string;
  tasks?: InputTask[];
  freeSlots?: TimeSlot[];
  classify?: boolean;
}

app.post("/v1/plans", async (c) => {
  const body = (await c.req.json()) as PlanRequest;
  let tasks = body.tasks ?? [];
  if (body.interviewId) {
    const interview = store.getInterview(body.interviewId);
    if (tasks.length === 0) {
      tasks = interview.goals.map((goal) => ({
        name: goal.name,
        durationMin: goal.weeklyMinutes ?? 60,
        goalId: goal.id,
      }));
    }
  }
  if (!body.freeSlots || body.freeSlots.length === 0) {
    throw new HttpError(400, "freeSlots are required (read the calendar or provide windows)");
  }
  if (body.classify !== false) {
    tasks = await classifyTasks(tasks);
  }
  const plan = store.savePlan(
    buildPlan({
      tasks,
      freeSlots: body.freeSlots,
      interviewId: body.interviewId,
    })
  );
  return c.json(plan, 201);
});

app.get("/v1/plans/:id", (c) => c.json(store.getPlan(c.req.param("id"))));

app.post("/v1/plans/:id/approve", (c) => {
  const plan = store.getPlan(c.req.param("id"));
  return c.json(store.savePlan(approvePlan(plan)));
});

interface WriteRequest {
  calendar?: string;
  pm?: string;
  timeZone?: string;
  calendarId?: string;
  projectId?: string;
}

app.post("/v1/plans/:id/write", async (c) => {
  const plan = store.getPlan(c.req.param("id"));
  const body = ((await c.req.json().catch(() => ({}))) as WriteRequest) ?? {};
  const result = await writeApprovedPlan(
    plan,
    {
      calendar: resolveCalendar(body.calendar),
      pm: resolvePm(body.pm),
    },
    {
      timeZone: body.timeZone,
      calendarId: body.calendarId,
      projectId: body.projectId,
    }
  );
  store.writes.set(plan.id, result);
  store.savePlan({ ...plan, status: "written", writtenAt: new Date().toISOString() });
  return c.json(result);
});

interface ReviewRequest {
  planId: string;
  completedIds?: string[];
  slippedIds?: string[];
  newTasks?: InputTask[];
  freeSlots: TimeSlot[];
}

app.post("/v1/reviews", async (c) => {
  const body = (await c.req.json()) as ReviewRequest;
  if (!body.planId) throw new HttpError(400, "planId is required");
  if (!body.freeSlots) throw new HttpError(400, "freeSlots are required");
  const previous = store.getPlan(body.planId);
  const next = store.savePlan(
    weeklyReview({
      previous,
      completedIds: body.completedIds,
      slippedIds: body.slippedIds,
      newTasks: body.newTasks,
      freeSlots: body.freeSlots,
    })
  );
  return c.json(next, 201);
});

app.post("/v1/calendar/free-slots", async (c) => {
  const body = (await c.req.json()) as {
    calendar?: string;
    start: string;
    end: string;
    timeZone: string;
    calendarId?: string;
    windows?: TimeSlot[];
  };
  const adapter = resolveCalendar(body.calendar);
  const slots = await adapter.listFreeSlots({
    start: body.start,
    end: body.end,
    timeZone: body.timeZone,
    calendarId: body.calendarId,
    windows: body.windows,
  });
  return c.json({ slots });
});

export default app;
