import type { Interview, Plan, WriteResult } from "./types.js";

export class MemoryStore {
  interviews = new Map<string, Interview>();
  plans = new Map<string, Plan>();
  writes = new Map<string, WriteResult>();

  saveInterview(interview: Interview): Interview {
    this.interviews.set(interview.id, interview);
    return interview;
  }

  getInterview(id: string): Interview {
    const value = this.interviews.get(id);
    if (!value) throw new HttpError(404, `interview not found: ${id}`);
    return value;
  }

  savePlan(plan: Plan): Plan {
    this.plans.set(plan.id, plan);
    return plan;
  }

  getPlan(id: string): Plan {
    const value = this.plans.get(id);
    if (!value) throw new HttpError(404, `plan not found: ${id}`);
    return value;
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const store = new MemoryStore();
