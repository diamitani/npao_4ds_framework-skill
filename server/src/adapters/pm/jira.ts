import type { PmAdapter, PmTaskInput, CreatedTask } from "./types.js";

export class JiraAdapter implements PmAdapter {
  readonly kind = "jira" as const;
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  private authHeader(): string {
    const email = this.env.JIRA_EMAIL;
    const token = this.env.JIRA_API_TOKEN;
    const host = this.env.JIRA_HOST;
    if (!email || !token || !host) {
      throw new Error("Set JIRA_HOST, JIRA_EMAIL, and JIRA_API_TOKEN.");
    }
    return "Basic " + Buffer.from(`${email}:${token}`).toString("base64");
  }

  private host(): string {
    return (this.env.JIRA_HOST || "").replace(/\/$/, "");
  }

  async createTask(input: PmTaskInput): Promise<CreatedTask> {
    const projectKey = input.projectId || this.env.JIRA_PROJECT_KEY;
    if (!projectKey) throw new Error("Set JIRA_PROJECT_KEY.");
    const description =
      input.description ?? input.block.description ?? "";
    const res = await fetch(`${this.host()}/rest/api/3/issue`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader(),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          summary: input.block.name,
          issuetype: { name: this.env.JIRA_ISSUE_TYPE || "Task" },
          description: {
            type: "doc",
            version: 1,
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: description }],
              },
            ],
          },
          duedate: input.block.end.slice(0, 10),
        },
      }),
    });
    if (!res.ok) throw new Error(`Jira createTask failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { id: string; key: string; self?: string };
    const browse = `${this.host()}/browse/${data.key}`;
    return { id: data.key, url: browse };
  }

  async updateTask(taskId: string, patch: { description?: string }): Promise<void> {
    const res = await fetch(`${this.host()}/rest/api/3/issue/${encodeURIComponent(taskId)}`, {
      method: "PUT",
      headers: {
        Authorization: this.authHeader(),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          description: {
            type: "doc",
            version: 1,
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: patch.description ?? "" }],
              },
            ],
          },
        },
      }),
    });
    if (!res.ok) throw new Error(`Jira updateTask failed: ${res.status} ${await res.text()}`);
  }
}
