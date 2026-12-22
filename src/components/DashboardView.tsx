import { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  Job,
  PRIORITY_META,
  Reminder,
  STATUS_META,
  UserSettings,
  ViewId,
} from '../types';
import {
  daysBetween,
  formatRelativeDate,
  formatShortDate,
  getLast7Days,
  isOverdueDate,
  isoToLocalDateStr,
  todayStr,
} from '../utils/dates';
import {
  getEffectiveDueDate,
  getSuggestedNextAction,
  isJobStale,
} from '../utils/reminders';
import { QuickAddBar } from './QuickAddBar';

interface DashboardViewProps {
  jobs: Job[];
  reminders: Reminder[];
  settings: UserSettings;
  onQuickCreate: (company: string, role: string) => void;
  onOpenAddModal: () => void;
  onSelectJob: (jobId: string) => void;
  onNavigate: (view: ViewId) => void;
  onMarkReminderDone: (id: string) => void;
  onSnoozeReminder: (id: string, days: number) => void;
  onClearSampleData: () => void;
}

export function DashboardView({
  jobs,
  reminders,
  settings,
  onQuickCreate,
  onOpenAddModal,
  onSelectJob,
  onNavigate,
  onMarkReminderDone,
  onSnoozeReminder,
  onClearSampleData,
}: DashboardViewProps) {
  const today = todayStr();
  const hasSampleJobs = jobs.some((j) => j.isSample);

  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const statusCounts = useMemo(() => {
    const counts = new Map<Job['status'], number>();
    for (const j of jobs) {
      counts.set(j.status, (counts.get(j.status) ?? 0) + 1);
    }
    return counts;
  }, [jobs]);

  const totalApplications = jobs.length;
  const submitted = jobs.filter((j) => j.status !== 'Wishlist');
  const responded = submitted.filter((j) =>
    ['OA / Assessment', 'Interview', 'Offer', 'Rejected'].includes(j.status)
  );
  const responseRate =
    submitted.length > 0 ? Math.round((responded.length / submitted.length) * 100) : 0;
  const interviewsCount = statusCounts.get('Interview') ?? 0;
  const offersCount = statusCounts.get('Offer') ?? 0;
  const staleCount = jobs.filter((j) => isJobStale(j, settings.staleDays)).length;

  const last7 = getLast7Days();
  const weekCounts = last7.map((day) => ({
    ...day,
    count: jobs.filter(
      (j) =>
        j.appliedDate === day.dateStr ||
        (!j.appliedDate && isoToLocalDateStr(j.createdAt) === day.dateStr)
    ).length,
  }));
  const appsThisWeek = weekCounts.reduce((sum, d) => sum + d.count, 0);
  const maxBar = Math.max(2, ...weekCounts.map((d) => d.count));

  // Today's focus: overdue & today reminders sorted by urgency
  const activeReminders = reminders
    .filter((r) => !r.done)
    .map((r) => ({
      reminder: r,
      due: getEffectiveDueDate(r),
      job: jobsById.get(r.jobId),
    }))
    .filter((item) => item.job && daysBetween(today, item.due) <= 2)
    .sort((a, b) => a.due.localeCompare(b.due));

  // Nearest upcoming deadlines (next 14 days or overdue active), skipping jobs already shown in reminders above
  const shownReminderJobIds = new Set(activeReminders.slice(0, 5).map((i) => i.job?.id));
  const upcomingDeadlines = jobs
    .filter(
      (j) =>
        j.deadlineDate &&
        !['Rejected', 'Ghosted'].includes(j.status) &&
        daysBetween(today, j.deadlineDate) <= 14 &&
        !shownReminderJobIds.has(j.id)
    )
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate))
    .slice(0, 5);

  const stats = [
    { label: 'Total jobs', value: totalApplications, sub: `${submitted.length} submitted` },
    { label: 'Response rate', value: `${responseRate}%`, sub: `${responded.length} replied` },
    { label: 'Interviews', value: interviewsCount, sub: 'active rounds' },
    { label: 'Offers', value: offersCount, sub: 'received' },
    { label: 'This week', value: appsThisWeek, sub: 'last 7 days' },
    {
      label: 'Stale',
      value: staleCount,
      sub: `>${settings.staleDays}d quiet`,
      warn: staleCount > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting + Quick Add */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Welcome back, {settings.displayName.split(' ')[0] || 'there'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {activeReminders.length > 0
                ? `${activeReminders.length} action${activeReminders.length === 1 ? '' : 's'} need your attention today.`
                : 'You are all caught up on follow-ups and deadlines.'}
            </p>
          </div>

          {hasSampleJobs && (
            <button
              type="button"
              onClick={onClearSampleData}
              className="self-start sm:self-auto text-xs font-medium text-slate-500 underline underline-offset-2 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              Clear sample data
            </button>
          )}
        </div>

        <QuickAddBar onQuickCreate={onQuickCreate} />
      </div>

      {/* Empty State */}
      {jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Your job search tracker is ready
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Add your first internship or role above in one line, click Add Job, or paste an email into AI Import.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add your first job</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('import')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Paste job or email</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Stat Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                <p
                  className={`mt-2 font-display text-2xl font-bold tabular-nums tracking-tight ${
                    s.warn
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {s.value}
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{s.sub}</p>
              </div>
            ))}
          </div>

          {/* Main 2-column grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-start">
            {/* Left 2 cols: Today's Focus */}
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Today's focus
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Due reminders and nearest deadlines
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reminders')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 cursor-pointer whitespace-nowrap"
                >
                  <span>All reminders</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeReminders.length === 0 && upcomingDeadlines.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No urgent reminders or upcoming deadlines in the next 2 weeks.
                  </div>
                ) : (
                  <>
                    {activeReminders.slice(0, 5).map(({ reminder, due, job }) => {
                      if (!job) return null;
                      const overdue = isOverdueDate(due);
                      return (
                        <div
                          key={reminder.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectJob(job.id)}
                            className="min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {reminder.title}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className={overdue ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                                {overdue ? `Overdue · ${formatRelativeDate(due)}` : formatRelativeDate(due)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{job.role}</span>
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onSnoozeReminder(reminder.id, 1)}
                              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                            >
                              Snooze 1d
                            </button>
                            <button
                              type="button"
                              onClick={() => onMarkReminderDone(reminder.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="h-3 w-3" />
                              <span>Done</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {upcomingDeadlines.length > 0 && (
                      <div className="bg-slate-50/60 px-5 py-2.5 dark:bg-slate-950/40">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Nearest deadlines
                        </p>
                      </div>
                    )}
                    {upcomingDeadlines.map((job) => {
                      const overdue = isOverdueDate(job.deadlineDate);
                      const next = getSuggestedNextAction(job);
                      const pm = PRIORITY_META[job.priority];
                      return (
                        <button
                          key={`dl_${job.id}`}
                          type="button"
                          onClick={() => onSelectJob(job.id)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`h-2 w-2 rounded-full shrink-0 ${pm.dot}`} aria-hidden="true" />
                              <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                                {job.company}
                              </span>
                              <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                              <span className="text-sm text-slate-600 dark:text-slate-400 truncate">
                                {job.role}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {STATUS_META[job.status].short} · {next.text}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                overdue
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {formatRelativeDate(job.deadlineDate)}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {formatShortDate(job.deadlineDate)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            {/* Right Col: Weekly Activity Chart + Pipeline Snapshot */}
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-baseline justify-between">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Weekly activity
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Applications over the last 7 days
                    </p>
                  </div>
                  <span className="font-mono text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {appsThisWeek}
                  </span>
                </div>

                <div className="mt-6 flex h-32 items-end justify-between gap-2">
                  {weekCounts.map((day) => {
                    const pct = day.count > 0 ? Math.max(14, Math.round((day.count / maxBar) * 100)) : 4;
                    const isToday = day.dateStr === today;
                    return (
                      <div key={day.dateStr} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {day.count > 0 ? day.count : ''}
                        </span>
                        <div
                          className={`w-full max-w-[28px] rounded-t-md transition-all ${
                            day.count > 0
                              ? isToday
                                ? 'bg-blue-600 dark:bg-blue-500'
                                : 'bg-blue-600/75 dark:bg-blue-500/70'
                              : 'bg-slate-100 dark:bg-slate-800'
                          }`}
                          style={{ height: `${pct}%` }}
                          title={`${day.label}: ${day.count} application${day.count === 1 ? '' : 's'}`}
                        />
                        <span
                          className={`text-[11px] font-medium ${
                            isToday
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pipeline Snapshot */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Pipeline snapshot
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('board')}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer whitespace-nowrap"
                  >
                    Open board
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(['Wishlist', 'Applied', 'OA / Assessment', 'Interview', 'Offer'] as const).map(
                    (status) => {
                      const count = statusCounts.get(status) ?? 0;
                      const pct = totalApplications > 0 ? Math.round((count / totalApplications) * 100) : 0;
                      const meta = STATUS_META[status];
                      return (
                        <div key={status} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                              <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" />
                              {status}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {count}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meta.dot}`}
                              style={{ width: `${count > 0 ? Math.max(6, pct) : 0}%` }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Next step: keep momentum steady</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('import')}
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                  >
                    AI Import
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
