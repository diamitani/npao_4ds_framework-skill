export type NpaoClass = "N" | "A" | "P" | "O";
export type BlockSize = 15 | 30 | 60 | 120;
export type PlanStatus = "draft" | "approved" | "written";
export type InterviewStep =
  | "goals"
  | "commitments"
  | "investment"
  | "resources"
  | "allocations"
  | "complete";

export const BLOCK_SIZES: BlockSize[] = [120, 60, 30, 15];
export const CAPACITY_RATIO = 0.8;
export const NPAO_ORDER: NpaoClass[] = ["N", "A", "P", "O"];

export interface TimeSlot {
  start: string;
  end: string;
}

export interface Goal {
  id: string;
  name: string;
  doneWhen?: string;
  deadline?: string;
  weeklyMinutes?: number;
}

export interface Investment {
  raw: string;
  hoursPerWeek?: number;
  money?: string;
  horizon?: string;
}

export interface Resources {
  raw: string;
  people?: string;
  skills?: string;
  budget?: string;
  calendar?: string;
  pm?: string;
}

export interface Interview {
  id: string;
  step: InterviewStep;
  question: string;
  goals: Goal[];
  commitments: string;
  investment: Investment;
  resources: Resources;
  createdAt: string;
  updatedAt: string;
}

export interface InputTask {
  name: string;
  class?: NpaoClass;
  description?: string;
  goalId?: string;
  /** Minutes of work; split into standard blocks if not already 15/30/60/120. */
  durationMin?: number;
  blocks?: BlockSize[];
}

export interface PlannedBlock {
  id: string;
  name: string;
  class: NpaoClass;
  durationMin: BlockSize;
  start: string;
  end: string;
  goalId?: string;
  description?: string;
}

export interface OverflowItem {
  name: string;
  class: NpaoClass;
  durationMin: number;
  reason: "exceeds_80_percent_capacity" | "no_contiguous_slot";
}

export interface Plan {
  id: string;
  interviewId?: string;
  status: PlanStatus;
  approvedAt?: string;
  writtenAt?: string;
  freeMinutes: number;
  usableMinutes: number;
  bufferMinutes: number;
  blocks: PlannedBlock[];
  overflow: OverflowItem[];
  flags: string[];
  createdAt: string;
}

export interface WriteResult {
  planId: string;
  calendar: Array<{
    blockId: string;
    eventId: string;
    url?: string;
    ics?: string;
  }>;
  pm: Array<{
    blockId: string;
    taskId: string;
    url?: string;
    body?: string;
  }>;
}
