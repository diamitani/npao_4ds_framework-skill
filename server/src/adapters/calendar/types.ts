import type { PlannedBlock, TimeSlot } from "../../types.js";

export interface FreeBusyQuery {
  start: string;
  end: string;
  timeZone: string;
  calendarId?: string;
  /** Working windows to subtract busy time from. If omitted, [start, end] is used. */
  windows?: TimeSlot[];
}

export interface CalendarEventInput {
  block: PlannedBlock;
  calendarId?: string;
  timeZone?: string;
  description?: string;
}

export interface CreatedEvent {
  id: string;
  url?: string;
  ics?: string;
}

export interface CalendarAdapter {
  readonly kind: "google" | "outlook" | "ics";
  listFreeSlots(query: FreeBusyQuery): Promise<TimeSlot[]>;
  createEvent(input: CalendarEventInput): Promise<CreatedEvent>;
  updateEvent?(eventId: string, patch: { description?: string }): Promise<void>;
}
