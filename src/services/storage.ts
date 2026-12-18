import {
  JOB_STATUSES,
  Job,
  JobStatus,
  PRIORITIES,
  Priority,
  Reminder,
  ReminderType,
  ResumeVersion,
  StatusChange,
  UserSettings,
  WorkspaceData,
} from '../types';
import { createDefaultSettings, createSampleJobs } from '../utils/seedData';
import { syncAutoReminders } from '../utils/reminders';
import { ensureResumeVersions } from '../utils/resumes';
import { isValidDateStr, makeId, todayStr } from '../utils/dates';
import { safeExternalUrl } from '../utils/security';

const SESSION_KEY = 'applytrail_session_email';
const WORKSPACE_PREFIX = 'applytrail_workspace_';
const VALID_REMINDER_TYPES: ReminderType[] = ['followup', 'deadline', 'stale', 'custom'];

export interface WorkspaceRepository {
  getSessionEmail(): string | null;
  setSessionEmail(email: string | null): void;
  loadWorkspace(email: string): Promise<WorkspaceData>;
  saveWorkspace(data: WorkspaceData): Promise<WorkspaceData>;
  deleteWorkspace(email: string): Promise<void>;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function workspaceKey(email: string): string {
  return `${WORKSPACE_PREFIX}${normalizeEmail(email)}`;
}

function asString(value: unknown, fallback = '', maxLen = 4000): string {
  return typeof value === 'string' ? value.slice(0, maxLen) : fallback;
}

function asStatus(value: unknown, fallback: JobStatus = 'Applied'): JobStatus {
  return typeof value === 'string' && JOB_STATUSES.includes(value as JobStatus)
    ? (value as JobStatus)
    : fallback;
}

function asPriority(value: unknown, fallback: Priority = 'Medium'): Priority {
  return typeof value === 'string' && PRIORITIES.includes(value as Priority)
    ? (value as Priority)
    : fallback;
}

function asIso(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value) return fallback;
  return Number.isNaN(new Date(value).getTime()) ? fallback : value;
}

function asDateStr(value: unknown): string {
  return typeof value === 'string' && isValidDateStr(value) ? value : '';
}

function sanitizeResumeVersion(raw: unknown): ResumeVersion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = asString(r.name, '', 160).trim();
  if (!name) return null;
  return {
    id: asString(r.id, '', 80).trim() || makeId('rv'),
    name,
    focus: asString(r.focus, '', 160).trim() || 'General',
    skillsSummary: asString(r.skillsSummary, '', 8000),
    updatedAt: asIso(r.updatedAt, new Date().toISOString()),
  };
}

function sanitizeSettings(email: string, raw: unknown): UserSettings {
  const defaults = createDefaultSettings(email);
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawVersions = Array.isArray(src.resumeVersions)
    ? src.resumeVersions
        .map(sanitizeResumeVersion)
        .filter((v): v is ResumeVersion => v !== null)
    : [];

  const merged: UserSettings = {
    displayName: asString(src.displayName, defaults.displayName, 120),
    resumeSummary: asString(src.resumeSummary, defaults.resumeSummary, 8000),
    targetRole: asString(src.targetRole, defaults.targetRole, 160),
    defaultResumeVersion: asString(
      src.defaultResumeVersion,
      defaults.defaultResumeVersion,
      160
    ),
    resumeVersions: rawVersions,
    followUpDays:
      typeof src.followUpDays === 'number' && Number.isFinite(src.followUpDays)
        ? Math.max(1, Math.min(60, Math.round(src.followUpDays)))
        : defaults.followUpDays,
    staleDays:
      typeof src.staleDays === 'number' && Number.isFinite(src.staleDays)
        ? Math.max(3, Math.min(90, Math.round(src.staleDays)))
        : defaults.staleDays,
    darkMode: typeof src.darkMode === 'boolean' ? src.darkMode : defaults.darkMode,
  };

  // Preserve legacy single resumeSummary when upgrading an older saved workspace
  const resumeVersions = ensureResumeVersions(merged);
  const hasDefault = resumeVersions.some(
    (v) => v.name.trim().toLowerCase() === merged.defaultResumeVersion.trim().toLowerCase()
  );
  return {
    ...merged,
    resumeVersions,
    defaultResumeVersion: hasDefault ? merged.defaultResumeVersion : resumeVersions[0].name,
  };
}

function sanitizeTimelineEntry(raw: unknown, fallbackStatus: JobStatus, nowIso: string): StatusChange | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  const to = asStatus(t.to, fallbackStatus);
  const from =
    t.from === null
      ? null
      : typeof t.from === 'string' && JOB_STATUSES.includes(t.from as JobStatus)
        ? (t.from as JobStatus)
        : null;
  return {
    id: asString(t.id, '', 80).trim() || makeId('tl'),
    from,
    to,
    at: asIso(t.at, nowIso),
    ...(typeof t.note === 'string' && t.note.trim() ? { note: t.note.slice(0, 500) } : {}),
  };
}

function sanitizeJob(raw: unknown): Job | null {
  if (!raw || typeof raw !== 'object') return null;
  const j = raw as Record<string, unknown>;
  const company = asString(j.company, '', 160).trim();
  const role = asString(j.role, '', 200).trim();
  if (!company && !role) return null;

  const nowIso = new Date().toISOString();
  const status = asStatus(j.status, 'Applied');
  const createdAt = asIso(j.createdAt, nowIso);
  const timelineRaw = Array.isArray(j.timeline)
    ? j.timeline
        .map((entry) => sanitizeTimelineEntry(entry, status, createdAt))
        .filter((e): e is StatusChange => e !== null)
    : [];

  return {
    id: asString(j.id, '', 100).trim() || makeId('job'),
    company: company || 'Untitled Company',
    role: role || 'Untitled Role',
    jobLink: safeExternalUrl(typeof j.jobLink === 'string' ? j.jobLink : '') || '',
    appliedDate: asDateStr(j.appliedDate),
    status,
    deadlineDate: asDateStr(j.deadlineDate),
    ...(typeof j.deadlineLabel === 'string' && j.deadlineLabel.trim()
      ? { deadlineLabel: j.deadlineLabel.trim().slice(0, 60) }
      : {}),
    notes: asString(j.notes, '', 8000),
    location: asString(j.location, '', 160),
    salary: asString(j.salary, '', 120),
    resumeVersion: asString(j.resumeVersion, '', 160),
    priority: asPriority(j.priority, 'Medium'),
    description: asString(j.description, '', 16000),
    skills: Array.isArray(j.skills)
      ? j.skills
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 32)
      : [],
    timeline:
      timelineRaw.length > 0
        ? timelineRaw
        : [{ id: makeId('tl'), from: null, to: status, at: createdAt }],
    createdAt,
    updatedAt: asIso(j.updatedAt, createdAt),
    statusChangedAt: asIso(j.statusChangedAt, createdAt),
    ...(j.isSample === true ? { isSample: true } : {}),
  };
}

function sanitizeReminder(raw: unknown): Reminder | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const jobId = asString(r.jobId, '', 100).trim();
  const title = asString(r.title, '', 240).trim();
  if (!jobId || !title) return null;
  const type =
    typeof r.type === 'string' && VALID_REMINDER_TYPES.includes(r.type as ReminderType)
      ? (r.type as ReminderType)
      : 'custom';
  const dueDate = asDateStr(r.dueDate) || todayStr();
  const snoozedUntil = asDateStr(r.snoozedUntil);
  return {
    id: asString(r.id, '', 100).trim() || makeId('rem'),
    jobId,
    type,
    title,
    detail: asString(r.detail, '', 500),
    dueDate,
    done: Boolean(r.done),
    ...(snoozedUntil ? { snoozedUntil } : {}),
    ...(typeof r.autoKey === 'string' && r.autoKey.trim()
      ? { autoKey: r.autoKey.trim().slice(0, 200) }
      : {}),
    createdAt: asIso(r.createdAt, new Date().toISOString()),
  };
}

function createInitialWorkspace(email: string): WorkspaceData {
  const normalized = normalizeEmail(email);
  const settings = createDefaultSettings(normalized);
  const jobs = createSampleJobs();
  const reminders = syncAutoReminders(jobs, [], settings);
  return {
    email: normalized,
    jobs,
    reminders,
    settings,
    lastSyncedAt: new Date().toISOString(),
    version: 1,
  };
}

export function hydrateWorkspace(email: string, parsed: Partial<WorkspaceData>): WorkspaceData {
  const normalized = normalizeEmail(email);
  const settings = sanitizeSettings(normalized, parsed.settings);
  const jobs = Array.isArray(parsed.jobs)
    ? parsed.jobs.map(sanitizeJob).filter((j): j is Job => j !== null)
    : [];
  const rawReminders = Array.isArray(parsed.reminders)
    ? parsed.reminders.map(sanitizeReminder).filter((r): r is Reminder => r !== null)
    : [];
  const reminders = syncAutoReminders(jobs, rawReminders, settings);
  return {
    email: normalized,
    jobs,
    reminders,
    settings,
    lastSyncedAt: asIso(parsed.lastSyncedAt, new Date().toISOString()),
    version: typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? parsed.version : 1,
  };
}

/**
 * Download a portable JSON snapshot of the user's workspace (jobs, reminders,
 * settings, and resume versions) for manual backup or moving between devices.
 */
export function exportWorkspaceBackup(data: WorkspaceData): void {
  const payload = {
    app: 'ApplyTrail',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspace: data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `applytrail-backup-${todayStr()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseWorkspaceBackup(
  email: string,
  jsonText: string
): { data: WorkspaceData | null; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const rawWorkspace = parsed?.workspace ?? parsed;
    if (!rawWorkspace || typeof rawWorkspace !== 'object' || !Array.isArray(rawWorkspace.jobs)) {
      return { data: null, error: 'That file does not look like a valid ApplyTrail backup.' };
    }
    return { data: hydrateWorkspace(email, rawWorkspace as Partial<WorkspaceData>) };
  } catch {
    return { data: null, error: 'Could not parse JSON backup file.' };
  }
}

/**
 * Browser localStorage implementation of WorkspaceRepository, scoped per email.
 * Implement this same interface with Firebase Firestore or Supabase Postgres
 * to enable real cross-device sync and authentication later.
 */
export const workspaceRepository: WorkspaceRepository = {
  getSessionEmail(): string | null {
    try {
      const value = localStorage.getItem(SESSION_KEY);
      return value ? normalizeEmail(value) : null;
    } catch {
      return null;
    }
  },

  setSessionEmail(email: string | null): void {
    try {
      if (email) {
        localStorage.setItem(SESSION_KEY, normalizeEmail(email));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  },

  async loadWorkspace(email: string): Promise<WorkspaceData> {
    const normalized = normalizeEmail(email);
    const key = workspaceKey(normalized);
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        const seeded = createInitialWorkspace(normalized);
        localStorage.setItem(key, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
      return hydrateWorkspace(normalized, parsed);
    } catch {
      return createInitialWorkspace(normalized);
    }
  },

  async saveWorkspace(data: WorkspaceData): Promise<WorkspaceData> {
    const stamped: WorkspaceData = {
      ...data,
      email: normalizeEmail(data.email),
      lastSyncedAt: new Date().toISOString(),
    };
    localStorage.setItem(workspaceKey(stamped.email), JSON.stringify(stamped));
    return stamped;
  },

  async deleteWorkspace(email: string): Promise<void> {
    localStorage.removeItem(workspaceKey(email));
  },
};
