import type { PlannedBlock } from "../../types.js";
import type { CreatedTask, PmAdapter, PmTaskInput } from "./types.js";

function row(block: PlannedBlock, description?: string): string[] {
  return [
    block.id,
    block.name,
    block.class,
    String(block.durationMin),
    block.start,
    block.end,
    block.goalId ?? "",
    description ?? block.description ?? "",
  ];
}

export function toCsv(blocks: PlannedBlock[]): string {
  const header = [
    "id",
    "name",
    "class",
    "duration_min",
    "start",
    "end",
    "goal_id",
    "description",
  ];
  const lines = [header, ...blocks.map((b) => row(b))].map((cols) =>
    cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
  );
  return lines.join("\n") + "\n";
}

export function toMarkdown(blocks: PlannedBlock[]): string {
  const lines = [
    "| ID | Class | Duration | Start | End | Task |",
    "|---|---|---:|---|---|---|",
    ...blocks.map(
      (b) =>
        `| ${b.id} | ${b.class} | ${b.durationMin}m | ${b.start} | ${b.end} | ${b.name} |`
    ),
    "",
  ];
  return lines.join("\n");
}

export class CsvPmAdapter implements PmAdapter {
  readonly kind = "csv" as const;
  readonly rows: PlannedBlock[] = [];

  async createTask(input: PmTaskInput): Promise<CreatedTask> {
    this.rows.push(input.block);
    return { id: input.block.id, body: toCsv([input.block]) };
  }

  export(): string {
    return toCsv(this.rows);
  }
}

export class MarkdownPmAdapter implements PmAdapter {
  readonly kind = "markdown" as const;
  readonly rows: PlannedBlock[] = [];

  async createTask(input: PmTaskInput): Promise<CreatedTask> {
    this.rows.push(input.block);
    return { id: input.block.id, body: toMarkdown([input.block]) };
  }

  export(): string {
    return toMarkdown(this.rows);
  }
}
