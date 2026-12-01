import type { CalendarAdapter } from "./adapters/calendar/types.js";
import type { PmAdapter } from "./adapters/pm/types.js";
import { HttpError } from "./store.js";
import type { Plan, WriteResult } from "./types.js";

function linkDescription(
  blockName: string,
  npaoId: string,
  durationMin: number,
  counterpartLabel: string,
  counterpartId: string,
  counterpartUrl?: string
): string {
  const link = counterpartUrl ? `${counterpartLabel}: ${counterpartUrl}` : `${counterpartLabel} ID: ${counterpartId}`;
  return `${blockName}\nNPAO ID: ${npaoId}\nDuration: ${durationMin} minutes\n${link}`;
}

/**
 * Execute an approved plan: create PM tasks and calendar events, then
 * cross-link them. Refuses to write a plan that has not been approved.
 */
export async function writeApprovedPlan(
  plan: Plan,
  adapters: { calendar: CalendarAdapter; pm: PmAdapter },
  options?: { timeZone?: string; calendarId?: string; projectId?: string }
): Promise<WriteResult> {
  if (plan.status !== "approved") {
    throw new HttpError(
      409,
      `plan ${plan.id} is '${plan.status}', not approved. Call POST /v1/plans/${plan.id}/approve first.`
    );
  }

  const result: WriteResult = { planId: plan.id, calendar: [], pm: [] };

  for (const block of plan.blocks) {
    const baseNotes = `${block.description ?? ""}\nNPAO ID: ${block.id}\nDuration: ${block.durationMin} minutes\nClass: ${block.class}`.trim();

    const task = await adapters.pm.createTask({
      block,
      description: baseNotes,
      projectId: options?.projectId,
    });
    result.pm.push({ blockId: block.id, taskId: task.id, url: task.url, body: task.body });

    const eventDesc = linkDescription(
      block.name,
      block.id,
      block.durationMin,
      "Task",
      task.id,
      task.url
    );
    const event = await adapters.calendar.createEvent({
      block,
      calendarId: options?.calendarId,
      timeZone: options?.timeZone,
      description: eventDesc,
    });
    result.calendar.push({
      blockId: block.id,
      eventId: event.id,
      url: event.url,
      ics: event.ics,
    });

    const taskDesc = linkDescription(
      block.name,
      block.id,
      block.durationMin,
      "Calendar event",
      event.id,
      event.url
    );
    if (adapters.pm.updateTask) {
      await adapters.pm.updateTask(task.id, { description: taskDesc });
    }
    if (adapters.calendar.updateEvent && event.id) {
      await adapters.calendar.updateEvent(event.id, { description: eventDesc + `\n${taskDesc}` });
    }
  }

  return result;
}

export function approvePlan(plan: Plan, at?: string): Plan {
  if (plan.status === "written") {
    throw new HttpError(409, `plan ${plan.id} was already written`);
  }
  return {
    ...plan,
    status: "approved",
    approvedAt: at ?? new Date().toISOString(),
  };
}
