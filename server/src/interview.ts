import type {
  Goal,
  Interview,
  InterviewStep,
  Investment,
  Resources,
} from "./types.js";

export const QUESTIONS: Record<Exclude<InterviewStep, "complete">, string> = {
  goals:
    "What do you want to accomplish? Share outcomes, deadlines if any, and what done looks like.",
  commitments:
    "What responsibilities and commitments should we work around (job, family, recurring obligations, protected time)?",
  investment:
    "What are you willing to invest — hours per week, money, and how long should this plan run?",
  resources:
    "What resources do you have — people, skills, budget, and which calendar and project tools do you use?",
  allocations:
    "For each goal, how much time per week do you want to allocate? For example, 'Update my site: 2 hours/week'.",
};

const STEP_ORDER: InterviewStep[] = [
  "goals",
  "commitments",
  "investment",
  "resources",
  "allocations",
  "complete",
];

export function questionFor(step: InterviewStep): string {
  if (step === "complete") return "Interview complete. Ready to build a draft plan.";
  return QUESTIONS[step];
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function startInterview(): Interview {
  const ts = nowIso();
  return {
    id: newId("int"),
    step: "goals",
    question: questionFor("goals"),
    goals: [],
    commitments: "",
    investment: { raw: "" },
    resources: { raw: "" },
    createdAt: ts,
    updatedAt: ts,
  };
}

export interface AnswerInput {
  text?: string;
  goals?: Array<Partial<Goal> & { name: string }>;
  commitments?: string;
  investment?: Partial<Investment> & { raw?: string };
  resources?: Partial<Resources> & { raw?: string };
  allocations?: Array<{ goalId?: string; goal?: string; weeklyMinutes?: number; weeklyHours?: number }>;
}

export function parseGoals(text: string): Goal[] {
  return text
    .split(/\n|;|\u2022|^-\s+/m)
    .map((line) => line.replace(/^\s*\d+[\).:-]\s*/, "").trim())
    .filter((line) => line.length > 1)
    .map((name) => ({ id: newId("goal"), name }));
}

export function parseHours(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/i);
  if (!m) return undefined;
  return Number(m[1]);
}

export function parseAllocations(
  text: string,
  goals: Goal[]
): Array<{ goal: Goal; weeklyMinutes: number }> {
  const results: Array<{ goal: Goal; weeklyMinutes: number }> = [];
  const re =
    /([^:\n,]+):\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\s*(?:\/\s*week|per week|weekly)?/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const label = match[1].trim();
    const amount = Number(match[2]);
    const unit = match[3].toLowerCase();
    const weeklyMinutes = unit.startsWith("h") ? Math.round(amount * 60) : Math.round(amount);
    const goal =
      goals.find((g) => g.name.toLowerCase() === label.toLowerCase()) ||
      goals.find((g) => g.name.toLowerCase().includes(label.toLowerCase())) ||
      goals.find((g) => label.toLowerCase().includes(g.name.toLowerCase()));
    if (goal) {
      results.push({ goal, weeklyMinutes });
    } else {
      const created: Goal = { id: newId("goal"), name: label, weeklyMinutes };
      goals.push(created);
      results.push({ goal: created, weeklyMinutes });
    }
  }
  return results;
}

function nextStep(current: InterviewStep, interview: Interview): InterviewStep {
  const i = STEP_ORDER.indexOf(current);
  let next = STEP_ORDER[Math.min(i + 1, STEP_ORDER.length - 1)];
  // Skip allocations if there are no goals to allocate.
  if (next === "allocations" && interview.goals.length === 0) {
    next = "complete";
  }
  return next;
}

export function applyAnswer(interview: Interview, answer: AnswerInput): Interview {
  if (interview.step === "complete") return interview;
  const text = answer.text?.trim() ?? "";
  const updated: Interview = { ...interview, updatedAt: nowIso() };

  switch (interview.step) {
    case "goals": {
      const goals = (answer.goals ?? []).map((g) => ({
        id: g.id ?? newId("goal"),
        name: g.name,
        doneWhen: g.doneWhen,
        deadline: g.deadline,
        weeklyMinutes: g.weeklyMinutes,
      }));
      updated.goals = goals.length > 0 ? goals : parseGoals(text);
      break;
    }
    case "commitments":
      updated.commitments = answer.commitments ?? text;
      break;
    case "investment": {
      const inv = answer.investment ?? {};
      updated.investment = {
        raw: inv.raw ?? text,
        hoursPerWeek: inv.hoursPerWeek ?? parseHours(inv.raw ?? text),
        money: inv.money,
        horizon: inv.horizon,
      };
      break;
    }
    case "resources": {
      const res = answer.resources ?? {};
      updated.resources = {
        raw: res.raw ?? text,
        people: res.people,
        skills: res.skills,
        budget: res.budget,
        calendar: res.calendar,
        pm: res.pm,
      };
      break;
    }
    case "allocations": {
      if (answer.allocations && answer.allocations.length > 0) {
        for (const a of answer.allocations) {
          const minutes =
            a.weeklyMinutes ??
            (a.weeklyHours != null ? Math.round(a.weeklyHours * 60) : undefined);
          const goal =
            updated.goals.find((g) => g.id === a.goalId) ||
            updated.goals.find(
              (g) => a.goal && g.name.toLowerCase() === a.goal.toLowerCase()
            );
          if (goal && minutes != null) goal.weeklyMinutes = minutes;
        }
      } else if (text) {
        for (const row of parseAllocations(text, updated.goals)) {
          row.goal.weeklyMinutes = row.weeklyMinutes;
        }
      }
      break;
    }
  }

  updated.step = nextStep(interview.step, updated);
  updated.question = questionFor(updated.step);
  return updated;
}
