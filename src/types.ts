export type JobStatus =
  | 'Wishlist'
  | 'Applied'
  | 'OA / Assessment'
  | 'Interview'
  | 'Offer'
  | 'Rejected'
  | 'Ghosted';

export const JOB_STATUSES: JobStatus[] = [
  'Wishlist',
  'Applied',
  'OA / Assessment',
  'Interview',
  'Offer',
  'Rejected',
  'Ghosted',
];

export const ACTIVE_STATUSES: JobStatus[] = [
  'Wishlist',
  'Applied',
  'OA / Assessment',
  'Interview',
];

export type Priority = 'High' | 'Medium' | 'Low';

export const PRIORITIES: Priority[] = ['High', 'Medium', 'Low'];

export type ViewId =
  | 'dashboard'
  | 'board'
  | 'jobs'
  | 'calendar'
  | 'reminders'
  | 'import'
  | 'settings';

export interface StatusChange {
  id: string;
  from: JobStatus | null;
  to: JobStatus;
  at: string; // ISO string
  note?: string;
}

export interface Job {
  id: string;
  company: string;
  role: string;
  jobLink: string;
  appliedDate: string; // YYYY-MM-DD or ''
  status: JobStatus;
  deadlineDate: string; // YYYY-MM-DD or '' (deadline / OA / interview date)
  deadlineLabel?: string; // e.g. 'OA', 'Interview', 'Deadline'
  notes: string;
  location: string;
  salary: string;
  resumeVersion: string;
  priority: Priority;
  description: string;
  skills: string[];
  timeline: StatusChange[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
  statusChangedAt: string; // ISO
  isSample?: boolean;
}

export type ReminderType = 'followup' | 'deadline' | 'stale' | 'custom';

export interface Reminder {
  id: string;
  jobId: string;
  type: ReminderType;
  title: string;
  detail: string;
  dueDate: string; // YYYY-MM-DD
  done: boolean;
  snoozedUntil?: string; // YYYY-MM-DD
  autoKey?: string; // stable idempotency key per job+rule
  createdAt: string;
}

export interface ResumeVersion {
  id: string;
  name: string;
  focus: string;
  skillsSummary: string;
  updatedAt: string;
}

export interface UserSettings {
  displayName: string;
  resumeSummary: string;
  targetRole: string;
  defaultResumeVersion: string;
  resumeVersions: ResumeVersion[];
  followUpDays: number;
  staleDays: number;
  darkMode: boolean;
}

export interface WorkspaceData {
  email: string;
  jobs: Job[];
  reminders: Reminder[];
  settings: UserSettings;
  lastSyncedAt: string;
  version: number;
}

export interface ParsedJobDraft {
  company: string;
  role: string;
  location: string;
  deadlineDate: string;
  appliedDate: string;
  salary: string;
  jobLink: string;
  skills: string[];
  status: JobStatus;
  notes: string;
  rawText?: string;
}

export interface ResumeMatchResult {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  suggestion?: string;
  source: 'local' | 'ai';
  note?: string;
}

export interface FollowUpEmailResult {
  subject: string;
  body: string;
  source: 'local' | 'ai';
  note?: string;
}

export interface InterviewPrepResult {
  questions: Array<{ question: string; hint: string }>;
  topics: string[];
  quickTip: string;
  source: 'local' | 'ai';
  note?: string;
}

export type SyncState = 'synced' | 'saving' | 'error';

export const STATUS_META: Record<
  JobStatus,
  { dot: string; text: string; bgSoft: string; border: string; short: string }
> = {
  Wishlist: {
    dot: 'bg-slate-400',
    text: 'text-slate-700 dark:text-slate-300',
    bgSoft: 'bg-slate-100/80 dark:bg-slate-800/70',
    border: 'border-slate-200 dark:border-slate-700',
    short: 'Wishlist',
  },
  Applied: {
    dot: 'bg-blue-600',
    text: 'text-blue-700 dark:text-blue-300',
    bgSoft: 'bg-blue-50/80 dark:bg-blue-950/40',
    border: 'border-blue-200 dark:border-blue-900/60',
    short: 'Applied',
  },
  'OA / Assessment': {
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
    bgSoft: 'bg-amber-50/80 dark:bg-amber-950/40',
    border: 'border-amber-200 dark:border-amber-900/60',
    short: 'OA',
  },
  Interview: {
    dot: 'bg-indigo-600',
    text: 'text-indigo-700 dark:text-indigo-300',
    bgSoft: 'bg-indigo-50/80 dark:bg-indigo-950/40',
    border: 'border-indigo-200 dark:border-indigo-900/60',
    short: 'Interview',
  },
  Offer: {
    dot: 'bg-emerald-600',
    text: 'text-emerald-700 dark:text-emerald-300',
    bgSoft: 'bg-emerald-50/80 dark:bg-emerald-950/40',
    border: 'border-emerald-200 dark:border-emerald-900/60',
    short: 'Offer',
  },
  Rejected: {
    dot: 'bg-rose-600',
    text: 'text-rose-700 dark:text-rose-300',
    bgSoft: 'bg-rose-50/80 dark:bg-rose-950/40',
    border: 'border-rose-200 dark:border-rose-900/60',
    short: 'Rejected',
  },
  Ghosted: {
    dot: 'bg-zinc-500',
    text: 'text-zinc-600 dark:text-zinc-400',
    bgSoft: 'bg-zinc-100/80 dark:bg-zinc-800/60',
    border: 'border-zinc-200 dark:border-zinc-700',
    short: 'Ghosted',
  },
};

export const PRIORITY_META: Record<
  Priority,
  { dot: string; text: string; rank: number }
> = {
  High: { dot: 'bg-red-600', text: 'text-red-700 dark:text-red-400', rank: 0 },
  Medium: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', rank: 1 },
  Low: { dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-400', rank: 2 },
};
