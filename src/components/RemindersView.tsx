import { useMemo, useState } from 'react';
import { Bell, Check, RotateCcw } from 'lucide-react';
import { Job, Reminder } from '../types';
import { daysBetween, formatRelativeDate, formatShortDate, todayStr } from '../utils/dates';
import { getEffectiveDueDate } from '../utils/reminders';

interface RemindersViewProps {
  jobs: Job[];
  reminders: Reminder[];
  onMarkDone: (id: string) => void;
  onReopen: (id: string) => void;
  onSnooze: (id: string, days: number) => void;
  onSelectJob: (jobId: string) => void;
}

export function RemindersView({
  jobs,
  reminders,
  onMarkDone,
  onReopen,
  onSnooze,
  onSelectJob,
}: RemindersViewProps) {
  const [showDone, setShowDone] = useState(false);
  const today = todayStr();

  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const enriched = useMemo(
    () =>
      reminders
        .map((r) => ({
          reminder: r,
          due: getEffectiveDueDate(r),
          job: jobsById.get(r.jobId),
        }))
        .filter((i) => i.job)
        .sort((a, b) => a.due.localeCompare(b.due)),
    [reminders, jobsById]
  );

  const overdue = enriched.filter((i) => !i.reminder.done && daysBetween(today, i.due) < 0);
  const dueToday = enriched.filter((i) => !i.reminder.done && daysBetween(today, i.due) === 0);
  const upcoming = enriched.filter((i) => !i.reminder.done && daysBetween(today, i.due) > 0);
  const doneList = enriched.filter((i) => i.reminder.done);

  const renderGroup = (
    title: string,
    items: typeof enriched,
    tone: 'red' | 'blue' | 'slate'
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h3
            className={`font-display text-sm font-semibold ${
              tone === 'red'
                ? 'text-red-600 dark:text-red-400'
                : tone === 'blue'
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {title}
          </h3>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {items.length}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map(({ reminder, due, job }) => {
            if (!job) return null;
            const typeLabel =
              reminder.type === 'followup'
                ? 'Follow-up'
                : reminder.type === 'deadline'
                  ? 'Deadline alert'
                  : reminder.type === 'stale'
                    ? 'Stale check'
                    : 'Reminder';

            return (
              <div
                key={reminder.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectJob(job.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p
                    className={`text-sm font-medium ${
                      reminder.done
                        ? 'text-slate-400 line-through dark:text-slate-500'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {reminder.title}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{typeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`tabular-nums ${
                        !reminder.done && tone === 'red'
                          ? 'font-medium text-red-600 dark:text-red-400'
                          : ''
                      }`}
                    >
                      {formatRelativeDate(due)} ({formatShortDate(due)})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{reminder.detail}</span>
                  </p>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!reminder.done ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSnooze(reminder.id, 1)}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        Snooze 1d
                      </button>
                      <button
                        type="button"
                        onClick={() => onSnooze(reminder.id, 7)}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        Snooze 1w
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkDone(reminder.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Done</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onReopen(reminder.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reopen</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const activeTotal = overdue.length + dueToday.length + upcoming.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Automatic follow-ups (7d), deadline alerts (1d before), and stale nudges (14d).
        </p>
        {doneList.length > 0 && (
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="self-start sm:self-auto text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer whitespace-nowrap"
          >
            {showDone ? 'Hide completed' : `Show completed (${doneList.length})`}
          </button>
        )}
      </div>

      {activeTotal === 0 && !showDone ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <Bell className="mx-auto h-7 w-7 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            All reminders cleared
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            New reminders are generated automatically whenever you add a job or set a deadline.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {renderGroup('Overdue', overdue, 'red')}
          {renderGroup('Today', dueToday, 'blue')}
          {renderGroup('Upcoming', upcoming, 'slate')}
          {showDone && renderGroup('Completed', doneList, 'slate')}
        </div>
      )}
    </div>
  );
}
