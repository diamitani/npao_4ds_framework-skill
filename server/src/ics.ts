import type { PlannedBlock } from "./types.js";

function icsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export function blockToVEvent(block: PlannedBlock, description?: string): string {
  const desc = escapeText(description ?? block.description ?? "");
  return [
    "BEGIN:VEVENT",
    `UID:${block.id}@npao`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(block.start)}`,
    `DTEND:${icsDate(block.end)}`,
    `SUMMARY:${escapeText(block.name)}`,
    desc ? `DESCRIPTION:${desc}` : "",
    "END:VEVENT",
  ]
    .filter(Boolean)
    .join("\r\n");
}

export function toIcs(blocks: PlannedBlock[], calendarName = "NPAO Plan"): string {
  const events = blocks.map((b) => blockToVEvent(b)).join("\r\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NPAO//Schedule and Goal Manager//EN",
    `X-WR-CALNAME:${calendarName}`,
    events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
