import type { PmAdapter, PmTaskInput, CreatedTask } from "./types.js";

export class MondayAdapter implements PmAdapter {
  readonly kind = "monday" as const;
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  private token(): string {
    const token = this.env.MONDAY_API_TOKEN;
    if (!token) throw new Error("Set MONDAY_API_TOKEN to create Monday tasks.");
    return token;
  }

  private async graphql(query: string, variables: Record<string, unknown>): Promise<unknown> {
    const res = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: {
        Authorization: this.token(),
        "Content-Type": "application/json",
        "API-Version": "2024-10",
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new Error(`Monday API failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { data?: unknown; errors?: Array<{ message: string }> };
    if (data.errors?.length) throw new Error(`Monday API error: ${data.errors[0].message}`);
    return data.data;
  }

  async createTask(input: PmTaskInput): Promise<CreatedTask> {
    const boardId = input.projectId || this.env.MONDAY_BOARD_ID;
    if (!boardId) throw new Error("Set MONDAY_BOARD_ID.");
    const groupId = this.env.MONDAY_GROUP_ID;
    const columnValues = JSON.stringify({
      date4: { date: input.block.start.slice(0, 10) },
    });
    const data = (await this.graphql(
      `mutation ($boardId: ID!, $groupId: String, $name: String!, $columnValues: JSON) {
        create_item(board_id: $boardId, group_id: $groupId, item_name: $name, column_values: $columnValues) {
          id
        }
      }`,
      {
        boardId: String(boardId),
        groupId: groupId || undefined,
        name: input.block.name,
        columnValues,
      }
    )) as { create_item: { id: string } };
    const id = data.create_item.id;
    const note = input.description ?? input.block.description;
    if (note) {
      await this.graphql(
        `mutation ($itemId: ID!, $body: String!) {
          create_update(item_id: $itemId, body: $body) { id }
        }`,
        { itemId: id, body: note }
      );
    }
    return { id, url: `https://monday.com/boards/${boardId}/pulses/${id}` };
  }

  async updateTask(taskId: string, patch: { description?: string }): Promise<void> {
    if (!patch.description) return;
    await this.graphql(
      `mutation ($itemId: ID!, $body: String!) {
        create_update(item_id: $itemId, body: $body) { id }
      }`,
      { itemId: taskId, body: patch.description }
    );
  }
}
