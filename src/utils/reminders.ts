import { ACTIVE_STATUSES, Job, Reminder, UserSettings } from '../types';
import { addDaysStr, daysBetween, daysSinceIso, makeId, todayStr } from './dates';

/**
 * Reconciles automatic reminders for all jobs without losing done/snoozed states.
 * Rules:
 * 1) Follow-up reminder 7 days after applying if status is still "Applied".
 * 2) Reminder 1 day before any deadline / OA / interview date.
 * 3) Stale application alert if active and no update for 14 days.
 */
export function syncAutoReminders(
  jobs: Job[],
  existingReminders: Reminder[],
  settings: Pick<UserSettings, 'followUpDays' | 'staleDays'>
): Reminder[] {
  const followUpDays = Math.max(1, settings.followUpDays || 7);
  const staleDays = Math.max(3, settings.staleDays || 14);
  const today = todayStr();

  const existingByAutoKey = new Map<string, Reminder>();
  const customReminders: Reminder[] = [];
  const jobIdSet = new Set(jobs.map((j) => j.id));

  for (const r of existingReminders) {
    if (r.autoKey) {
      existingByAutoKey.set(r.autoKey, r);
    } else if (jobIdSet.has(r.jobId)) {
      customReminders.push(r);
    }
  }

  const nextAuto: Reminder[] = [];

  for (const job of jobs) {
    const isActive = ACTIVE_STATUSES.includes(job.status);

    // 1. Follow-up reminder: 7 days after applying if still in Applied
    if (job.status === 'Applied' && job.appliedDate) {
      const autoKey = `followup:${job.id}`;
      const dueDate = addDaysStr(job.appliedDate, followUpDays);
      const prev = existingByAutoKey.get(autoKey);
      nextAuto.push(
        prev
          ? {
              ...prev,
              title: `Follow up with ${job.company}`,
              detail: `${job.role} · applied ${job.appliedDate}`,
              dueDate: prev.snoozedUntil ? prev.snoozedUntil : dueDate,
            }
          : {
              id: makeId('rem'),
              jobId: job.id,
              type: 'followup',
              title: `Follow up with ${job.company}`,
              detail: `${job.role} · applied ${job.appliedDate}`,
              dueDate,
              done: false,
              autoKey,
              createdAt: new Date().toISOString(),
            }
      );
    }

    // 2. Deadline / OA / Interview reminder: 1 day before
    if (job.deadlineDate && !['Rejected', 'Ghosted'].includes(job.status)) {
      const autoKey = `deadline:${job.id}:${job.deadlineDate}`;
      const dueDate = addDaysStr(job.deadlineDate, -1);
      const stageLabel =
        job.status === 'OA / Assessment'
          ? 'OA'
          : job.status === 'Interview'
            ? 'Interview'
            : job.deadlineLabel || 'Deadline';
      const prev = existingByAutoKey.get(autoKey);
      nextAuto.push(
        prev
          ? {
              ...prev,
              title: `${stageLabel} coming up — ${job.company}`,
              detail: `${job.role} · due ${job.deadlineDate}`,
              dueDate: prev.snoozedUntil ? prev.snoozedUntil : dueDate,
            }
          : {
              id: makeId('rem'),
              jobId: job.id,
              type: 'deadline',
              title: `${stageLabel} coming up — ${job.company}`,
              detail: `${job.role} · due ${job.deadlineDate}`,
              dueDate,
              done: false,
              autoKey,
              createdAt: new Date().toISOString(),
            }
      );
    }

    // 3. Stale application alert: submitted active job untouched for >= staleDays
    const isSubmittedActive = isActive && job.status !== 'Wishlist';
    const untouchedDays = daysSinceIso(job.updatedAt || job.statusChangedAt || job.createdAt);
    const appliedDays = job.appliedDate ? daysBetween(job.appliedDate, today) : 0;
    const isStale =
      isSubmittedActive &&
      (untouchedDays >= staleDays ||
        (job.status === 'Applied' && appliedDays >= staleDays && job.timeline.length <= 1));

    if (isStale) {
      const autoKey = `stale:${job.id}`;
      const prev = existingByAutoKey.get(autoKey);
      nextAuto.push(
        prev
          ? {
              ...prev,
              title: `Stale application — ${job.company}`,
              detail: `${job.role} · no update in ${Math.max(untouchedDays, appliedDays)} days`,
              dueDate: prev.snoozedUntil ? prev.snoozedUntil : today,
            }
          : {
              id: makeId('rem'),
              jobId: job.id,
              type: 'stale',
              title: `Stale application — ${job.company}`,
              detail: `${job.role} · no update in ${Math.max(untouchedDays, appliedDays)} days`,
              dueDate: today,
              done: false,
              autoKey,
              createdAt: new Date().toISOString(),
            }
      );
    }
  }

  return [...nextAuto, ...customReminders];
}

export function isJobStale(job: Job, staleDays = 14): boolean {
  if (!ACTIVE_STATUSES.includes(job.status) || job.status === 'Wishlist') return false;
  const untouched = daysSinceIso(job.updatedAt || job.statusChangedAt || job.createdAt);
  const appliedDays = job.appliedDate ? daysBetween(job.appliedDate, todayStr()) : 0;
  return (
    untouched >= staleDays ||
    (job.status === 'Applied' && appliedDays >= staleDays && job.timeline.length <= 1)
  );
}

export function getEffectiveDueDate(reminder: Reminder): string {
  return reminder.snoozedUntil || reminder.dueDate;
}

export function getUrgencyRank(reminder: Reminder): number {
  const today = todayStr();
  const due = getEffectiveDueDate(reminder);
  const diff = daysBetween(today, due);
  if (diff < 0) return 0; // overdue
  if (diff === 0) return 1; // today
  if (diff <= 3) return 2; // soon
  return 3; // upcoming
}

export interface NextAction {
  text: string;
  urgency: 'high' | 'medium' | 'low';
}

export function getSuggestedNextAction(job: Job): NextAction {
  const today = todayStr();
  const deadlineDiff = job.deadlineDate ? daysBetween(today, job.deadlineDate) : null;
  const appliedDays = job.appliedDate ? daysBetween(job.appliedDate, today) : 0;

  if (job.status === 'Offer') {
    if (deadlineDiff !== null && deadlineDiff >= 0 && deadlineDiff <= 5) {
      return {
        text: `Review offer — decision due in ${deadlineDiff === 0 ? 'today' : `${deadlineDiff}d`}`,
        urgency: 'high',
      };
    }
    return { text: 'Review compensation & send response', urgency: 'medium' };
  }

  if (job.status === 'Rejected') {
    return { text: 'Archive learnings for next application', urgency: 'low' };
  }

  if (job.status === 'Ghosted') {
    return { text: 'Send one final polite check-in or move on', urgency: 'low' };
  }

  if (deadlineDiff !== null) {
    const label =
      job.status === 'OA / Assessment'
        ? 'OA'
        : job.status === 'Interview'
          ? 'interview'
          : 'deadline';
    if (deadlineDiff < 0) {
      return {
        text: `${label.charAt(0).toUpperCase() + label.slice(1)} passed ${Math.abs(deadlineDiff)}d ago — update status`,
        urgency: 'high',
      };
    }
    if (deadlineDiff === 0) {
      return { text: `${label.charAt(0).toUpperCase() + label.slice(1)} is today — stay focused`, urgency: 'high' };
    }
    if (deadlineDiff === 1) {
      return { text: `Prepare for ${label} tomorrow`, urgency: 'high' };
    }
    if (deadlineDiff <= 3) {
      return { text: `Prep for ${label} in ${deadlineDiff} days`, urgency: 'medium' };
    }
  }

  if (job.status === 'Interview') {
    return { text: 'Send thank-you mail & review past projects', urgency: 'medium' };
  }

  if (job.status === 'OA / Assessment') {
    return { text: 'Practice timed problems & check test link', urgency: 'medium' };
  }

  if (job.status === 'Applied') {
    if (appliedDays >= 14) {
      return { text: `Stale (${appliedDays}d) — follow up or mark ghosted`, urgency: 'high' };
    }
    if (appliedDays >= 7) {
      return { text: `Follow up — applied ${appliedDays} days ago, no reply`, urgency: 'medium' };
    }
    return { text: `Wait for reply (follow up in ${Math.max(1, 7 - appliedDays)}d)`, urgency: 'low' };
  }

  // Wishlist
  if (job.deadlineDate && deadlineDiff !== null && deadlineDiff <= 7) {
    return { text: `Submit application — deadline in ${deadlineDiff}d`, urgency: 'high' };
  }
  return { text: 'Tailor resume & submit application', urgency: 'low' };
}
