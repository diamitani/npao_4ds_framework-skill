import { busyToFree } from "../../freebusy.js";
import { refreshMicrosoftAccessToken } from "../../oauth.js";
import type { TimeSlot } from "../../types.js";
import type { CalendarAdapter, CalendarEventInput, CreatedEvent, FreeBusyQuery } from "./types.js";

interface GraphScheduleResponse {
  value?: Array<{
    scheduleItems?: Array<{ start: { dateTime: string }; end: { dateTime: string } }>;
  }>;
}

export class OutlookCalendarAdapter implements CalendarAdapter {
  readonly kind = "outlook" as const;
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  private async token(): Promise<string> {
    return refreshMicrosoftAccessToken(this.env);
  }

  async listFreeSlots(query: FreeBusyQuery): Promise<TimeSlot[]> {
    const token = await this.token();
    const scheduleId = query.calendarId || this.env.MS_SCHEDULE_ID || this.env.MS_USER_EMAIL;
    if (!scheduleId) {
      throw new Error("Set MS_USER_EMAIL or pass calendarId for Outlook free/busy.");
    }
    const res = await fetch("https://graph.microsoft.com/v1.0/me/calendar/getSchedule", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        schedules: [scheduleId],
        startTime: { dateTime: query.start, timeZone: query.timeZone },
        endTime: { dateTime: query.end, timeZone: query.timeZone },
        availabilityViewInterval: 15,
      }),
    });
    if (!res.ok) throw new Error(`Outlook getSchedule failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as GraphScheduleResponse;
    const busy = (data.value?.[0]?.scheduleItems ?? []).map((item) => ({
      start: new Date(item.start.dateTime).toISOString(),
      end: new Date(item.end.dateTime).toISOString(),
    }));
    const windows = query.windows ?? [{ start: query.start, end: query.end }];
    return busyToFree(windows, busy);
  }

  async createEvent(input: CalendarEventInput): Promise<CreatedEvent> {
    const token = await this.token();
    const res = await fetch("https://graph.microsoft.com/v1.0/me/events", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        subject: input.block.name,
        body: {
          contentType: "text",
          content: input.description ?? input.block.description ?? "",
        },
        start: { dateTime: input.block.start, timeZone: input.timeZone || "UTC" },
        end: { dateTime: input.block.end, timeZone: input.timeZone || "UTC" },
        singleValueExtendedProperties: [
          {
            id: "String {66f5a359-4659-4830-9070-00047ec6ac6e} Name NpaoId",
            value: input.block.id,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Outlook createEvent failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { id: string; webLink?: string };
    return { id: data.id, url: data.webLink };
  }

  async updateEvent(eventId: string, patch: { description?: string }): Promise<void> {
    const token = await this.token();
    const res = await fetch(`https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        body: { contentType: "text", content: patch.description ?? "" },
      }),
    });
    if (!res.ok) throw new Error(`Outlook updateEvent failed: ${res.status} ${await res.text()}`);
  }
}
