import { GoogleCalendarAdapter } from "./adapters/calendar/google.js";
import { IcsCalendarAdapter } from "./adapters/calendar/ics.js";
import { OutlookCalendarAdapter } from "./adapters/calendar/outlook.js";
import type { CalendarAdapter } from "./adapters/calendar/types.js";
import { AsanaAdapter } from "./adapters/pm/asana.js";
import { CsvPmAdapter, MarkdownPmAdapter } from "./adapters/pm/fallback.js";
import { JiraAdapter } from "./adapters/pm/jira.js";
import { MondayAdapter } from "./adapters/pm/monday.js";
import type { PmAdapter } from "./adapters/pm/types.js";

export type CalendarKind = "google" | "outlook" | "ics";
export type PmKind = "asana" | "jira" | "monday" | "csv" | "markdown";

export function resolveCalendar(
  kind?: string,
  env: NodeJS.ProcessEnv = process.env
): CalendarAdapter {
  const requested = (kind || env.NPAO_CALENDAR || "ics").toLowerCase();
  switch (requested) {
    case "google":
      return new GoogleCalendarAdapter(env);
    case "outlook":
    case "microsoft":
    case "graph":
      return new OutlookCalendarAdapter(env);
    case "ics":
      return new IcsCalendarAdapter();
    default:
      throw new Error(`unknown calendar adapter: ${requested}`);
  }
}

export function resolvePm(kind?: string, env: NodeJS.ProcessEnv = process.env): PmAdapter {
  const requested = (kind || env.NPAO_PM || "markdown").toLowerCase();
  switch (requested) {
    case "asana":
      return new AsanaAdapter(env);
    case "jira":
      return new JiraAdapter(env);
    case "monday":
      return new MondayAdapter(env);
    case "csv":
      return new CsvPmAdapter();
    case "markdown":
    case "md":
      return new MarkdownPmAdapter();
    default:
      throw new Error(`unknown PM adapter: ${requested}`);
  }
}
