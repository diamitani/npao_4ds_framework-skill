import { toIcs, blockToVEvent } from "../../ics.js";
import type { TimeSlot } from "../../types.js";
import type { CalendarAdapter, CalendarEventInput, CreatedEvent, FreeBusyQuery } from "./types.js";

/**
 * Fallback adapter: does not read a live calendar. Callers must pass free
 * slots (from the interview / manual schedule). Creates downloadable .ics.
 */
export class IcsCalendarAdapter implements CalendarAdapter {
  readonly kind = "ics" as const;
  private readonly events: string[] = [];

  async listFreeSlots(query: FreeBusyQuery): Promise<TimeSlot[]> {
    if (query.windows && query.windows.length > 0) return query.windows;
    return [{ start: query.start, end: query.end }];
  }

  async createEvent(input: CalendarEventInput): Promise<CreatedEvent> {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//NPAO//Schedule and Goal Manager//EN",
      blockToVEvent(input.block, input.description),
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    this.events.push(ics);
    return { id: input.block.id, ics };
  }

  calendar(blocks = inputBlocks(this)): string {
    return this.events.join("\n") || toIcs(blocks);
  }
}

function inputBlocks(_adapter: IcsCalendarAdapter) {
  return [];
}
