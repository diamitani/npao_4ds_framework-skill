import type { PmAdapter, PmTaskInput, CreatedTask } from "./types.js";

export class AsanaAdapter implements PmAdapter {
  readonly kind = "asana" as const;
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  private token(): string {
    const token = this.env.ASANA_ACCESS_TOKEN;
    if (!token) throw new Error("Set ASANA_ACCESS_TOKEN to create Asana tasks.");
    return token;
  }

  async createTask(input: PmTaskInput): Promise<CreatedTask> {
    const project = input.projectId || this.env.ASANA_PROJECT_GID;
    const workspace = this.env.ASANA_WORKSPACE_GID;
    if (!project && !workspace) {
      throw new Error("Set ASANA_PROJECT_GID or ASANA_WORKSPACE_GID.");
    }
    const body: Record<string, unknown> = {
      name: input.block.name,
      notes: input.description ?? input.block.description ?? "",
      due_on: input.block.end.slice(0, 10),
      start_on: input.block.start.slice(0, 10),
      pretty_date: true,
    };
    if (project) body.projects = [project];
    if (workspace) body.workspace = workspace;
    const res = await fetch("https://app.asana.com/api/1.0/tasks", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ data: body }),
    });
    if (!res.ok) throw new Error(`Asana createTask failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { data: { gid: string; permalink_url?: string } };
    return { id: data.data.gid, url: data.data.permalink_url };
  }

  async updateTask(taskId: string, patch: { description?: string }): Promise<void> {
    const res = await fetch(`https://app.asana.com/api/1.0/tasks/${encodeURIComponent(taskId)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${this.token()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ data: { notes: patch.description } }),
    });
    if (!res.ok) throw new Error(`Asana updateTask failed: ${res.status} ${await res.text()}`);
  }
}
