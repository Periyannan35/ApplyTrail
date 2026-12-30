import {
  FollowUpEmailResult,
  InterviewPrepResult,
  Job,
  ParsedJobDraft,
  ResumeMatchResult,
} from '../types';
import {
  computeResumeMatchLocal,
  generateFollowUpEmailLocal,
  generateInterviewPrepLocal,
  parseEmailsBulkLocal,
  parseJobTextLocal,
} from '../utils/localAi';
import { safeExternalUrl } from '../utils/security';

const REQUEST_TIMEOUT_MS = 25_000;

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  if (isOffline()) {
    const err = new Error('Offline mode active.') as Error & { code?: string };
    err.code = 'OFFLINE';
    throw err;
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
        code?: string;
        status?: number;
      };
      err.code = data?.code;
      err.status = res.status;
      throw err;
    }
    return data as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function fallbackReason(err: unknown, verb: string): string {
  const code =
    err instanceof Error && 'code' in err ? (err as { code?: string }).code : undefined;
  if (code === 'OFFLINE') return `${verb} locally — you are currently offline.`;
  if (code === 'MISSING_API_KEY') return `${verb} locally — AI API key is not configured.`;
  if (code === 'RATE_LIMITED') return `${verb} locally — AI rate limit reached.`;
  if (code === 'TIMEOUT') return `${verb} locally — AI request timed out.`;
  return `${verb} locally — AI endpoint unavailable.`;
}

function sanitizeDraft(draft: ParsedJobDraft, fallbackRaw?: string): ParsedJobDraft {
  return {
    ...draft,
    company: String(draft.company || '').trim(),
    role: String(draft.role || '').trim(),
    location: String(draft.location || '').trim(),
    salary: String(draft.salary || '').trim(),
    jobLink: safeExternalUrl(draft.jobLink) || '',
    skills: Array.isArray(draft.skills)
      ? draft.skills.filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
      : [],
    notes: String(draft.notes || '').trim(),
    rawText: draft.rawText ?? fallbackRaw,
  };
}

export async function checkAiAvailability(): Promise<boolean> {
  if (isOffline()) return false;
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.aiConfigured);
  } catch {
    return false;
  }
}

export async function parseJobWithAi(
  text: string
): Promise<{ data: ParsedJobDraft; source: 'ai' | 'local'; note?: string }> {
  try {
    const resp = await postJson<{ source: 'ai'; data: ParsedJobDraft }>('/api/ai/parse-job', {
      text,
    });
    return { data: sanitizeDraft(resp.data, text), source: 'ai' };
  } catch (err) {
    return {
      data: parseJobTextLocal(text),
      source: 'local',
      note: fallbackReason(err, 'Parsed'),
    };
  }
}

export async function parseEmailsBulkWithAi(
  text: string
): Promise<{ items: ParsedJobDraft[]; source: 'ai' | 'local'; note?: string }> {
  try {
    const resp = await postJson<{ source: 'ai'; items: ParsedJobDraft[] }>(
      '/api/ai/parse-emails',
      { text }
    );
    return {
      items: Array.isArray(resp.items) ? resp.items.map((d) => sanitizeDraft(d)) : [],
      source: 'ai',
    };
  } catch (err) {
    return {
      items: parseEmailsBulkLocal(text),
      source: 'local',
      note: fallbackReason(err, 'Parsed'),
    };
  }
}

export async function generateFollowUpEmail(
  job: Job,
  candidateName: string,
  emailType: string = 'auto'
): Promise<FollowUpEmailResult> {
  try {
    const resp = await postJson<{ subject: string; body: string }>('/api/ai/followup-email', {
      company: job.company,
      role: job.role,
      status: job.status,
      appliedDate: job.appliedDate,
      notes: job.notes,
      candidateName,
      emailType,
    });
    return { subject: resp.subject, body: resp.body, source: 'ai' };
  } catch (err) {
    const local = generateFollowUpEmailLocal(job, candidateName, emailType);
    return { ...local, note: fallbackReason(err, 'Generated') };
  }
}

export async function generateInterviewPrep(job: Job): Promise<InterviewPrepResult> {
  try {
    const resp = await postJson<{
      questions: Array<{ question: string; hint: string }>;
      topics: string[];
      quickTip: string;
    }>('/api/ai/interview-prep', {
      company: job.company,
      role: job.role,
      description: job.description || job.notes,
      skills: job.skills,
    });
    return { ...resp, source: 'ai' };
  } catch (err) {
    const local = generateInterviewPrepLocal(job);
    return { ...local, note: fallbackReason(err, 'Generated') };
  }
}

export async function computeResumeMatchWithAi(
  resumeSummary: string,
  job: Job
): Promise<ResumeMatchResult> {
  try {
    const resp = await postJson<{
      score: number;
      matchedSkills: string[];
      missingSkills: string[];
      suggestion: string;
    }>('/api/ai/resume-match', {
      resumeSummary,
      jobDescription: job.description || job.notes,
      role: job.role,
      skills: job.skills,
    });
    return { ...resp, source: 'ai' };
  } catch (err) {
    const fallback = computeResumeMatchLocal(resumeSummary, job);
    return { ...fallback, note: fallbackReason(err, 'Matched') };
  }
}
