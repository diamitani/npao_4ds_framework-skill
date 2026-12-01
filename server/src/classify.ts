import type { InputTask, NpaoClass } from "./types.js";

const NECESSITY_RE =
  /\b(must|blocker|blocking|unblock|required|overdue|hard.?depend|access|credential|pay (rent|bills)|cannot proceed|can't start)\b/i;
const ANXIETY_RE =
  /\b(peace|anxiety|nagging|lingering|open loop|unfinished|backlog|appointment|admin|unresolved|worry|haunting)\b/i;
const PRIORITY_RE =
  /\b(need|mission|ship|deliver|core|launch|goal|deadline|milestone|primary)\b/i;
const OPPORTUNITY_RE =
  /\b(could|can|opportunity|explore|nice to have|optional|growth|experiment|leverage|someday)\b/i;

export function classifyHeuristic(task: InputTask): NpaoClass {
  const text = `${task.name} ${task.description ?? ""}`;
  if (NECESSITY_RE.test(text)) return "N";
  if (ANXIETY_RE.test(text)) return "A";
  if (PRIORITY_RE.test(text)) return "P";
  if (OPPORTUNITY_RE.test(text)) return "O";
  return "P";
}

interface LlmEnv {
  NPAO_LLM_ENABLED?: string;
  NPAO_LLM_API_KEY?: string;
  OPENAI_API_KEY?: string;
  NPAO_LLM_BASE_URL?: string;
  NPAO_LLM_MODEL?: string;
}

async function classifyWithLlm(task: InputTask, env: LlmEnv): Promise<NpaoClass> {
  const key = env.NPAO_LLM_API_KEY || env.OPENAI_API_KEY;
  if (!key) throw new Error("missing LLM API key");
  const base = (env.NPAO_LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = env.NPAO_LLM_MODEL || "gpt-4o-mini";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            'Classify the task as exactly one of N, A, P, or O. N=Necessity (hard blocker), A=Anxiety (open loop / cognitive friction; clear before Priority), P=Priority (mission-critical), O=Opportunity (optional growth). Reply with a single letter.',
        },
        {
          role: "user",
          content: `${task.name}\n${task.description ?? ""}`,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM classify failed: ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const letter = (data.choices?.[0]?.message?.content ?? "").trim().toUpperCase();
  if (letter.startsWith("N")) return "N";
  if (letter.startsWith("A")) return "A";
  if (letter.startsWith("O")) return "O";
  if (letter.startsWith("P")) return "P";
  throw new Error("unrecognized LLM class");
}

export async function classifyTask(
  task: InputTask,
  env: LlmEnv = process.env
): Promise<NpaoClass> {
  if (task.class) return task.class;
  if (env.NPAO_LLM_ENABLED === "true" && (env.NPAO_LLM_API_KEY || env.OPENAI_API_KEY)) {
    try {
      return await classifyWithLlm(task, env);
    } catch {
      return classifyHeuristic(task);
    }
  }
  return classifyHeuristic(task);
}

export async function classifyTasks(
  tasks: InputTask[],
  env: LlmEnv = process.env
): Promise<InputTask[]> {
  const out: InputTask[] = [];
  for (const task of tasks) {
    out.push({ ...task, class: await classifyTask(task, env) });
  }
  return out;
}
