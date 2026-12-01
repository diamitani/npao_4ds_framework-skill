import { busyToFree } from "../../freebusy.js";
import { refreshGoogleAccessToken } from "../../oauth.js";
import type { TimeSlot } from "../../types.js";
import type { CalendarAdapter, CalendarEventInput, CreatedEvent, FreeBusyQuery } from "./types.js";

interface GoogleBusyResponse {
  calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
  error?: { message?: string };
}

export class GoogleCalendarAdapter implements CalendarAdapter {
  readonly kind = "google" as const;
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  private async token(): Promise<string> {
    return refreshGoogleAccessToken(this.env);
  }

  async listFreeSlots(query: FreeBusyQuery): Promise<TimeSlot[]> {
    const token = await this.token();
    const calendarId = query.calendarId || this.env.GOOGLE_CALENDAR_ID || "primary";
    const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin: query.start,
        timeMax: query.end,
        timeZone: query.timeZone,
        items: [{ id: calendarId }],
      }),
    });
    if (!res.ok) throw new Error(`Google freeBusy failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as GoogleBusyResponse;
    const busy = (data.calendars?.[calendarId]?.busy ?? []).map((b) => ({
      start: new Date(b.start).toISOString(),
      end: new Date(b.end).toISOString(),
    }));
    const windows = query.windows ?? [{ start: query.start, end: query.end }];
    return busyToFree(windows, busy);
  }

  async createEvent(input: CalendarEventInput): Promise<CreatedEvent> {
    const token = await this.token();
    const calendarId = input.calendarId || this.env.GOOGLE_CALENDAR_ID || "primary";
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: input.block.name,
          description: input.description ?? input.block.description ?? "",
          start: { dateTime: input.block.start, timeZone: input.timeZone },
          end: { dateTime: input.block.end, timeZone: input.timeZone },
          extendedProperties: { private: { npaoId: input.block.id } },
        }),
      }
    );
    if (!res.ok) throw new Error(`Google createEvent failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { id: string; htmlLink?: string };
    return { id: data.id, url: data.htmlLink };
  }

  async updateEvent(eventId: string, patch: { description?: string }): Promise<void> {
    const token = await this.token();
    const calendarId = this.env.GOOGLE_CALENDAR_ID || "primary";
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ description: patch.description }),
      }
    );
    if (!res.ok) throw new Error(`Google updateEvent failed: ${res.status} ${await res.text()}`);
  }
}
