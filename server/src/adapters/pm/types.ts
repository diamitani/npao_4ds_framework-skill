import type { PlannedBlock } from "../../types.js";

export interface PmTaskInput {
  block: PlannedBlock;
  description?: string;
  projectId?: string;
}

export interface CreatedTask {
  id: string;
  url?: string;
  body?: string;
}

export interface PmAdapter {
  readonly kind: "asana" | "jira" | "monday" | "csv" | "markdown";
  createTask(input: PmTaskInput): Promise<CreatedTask>;
  updateTask?(taskId: string, patch: { description?: string }): Promise<void>;
}
