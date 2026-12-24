import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Job, Reminder, STATUS_META } from '../types';
import {
  formatDateWithYear,
  isOverdueDate,
  todayStr,
  toDateStr,
} from '../utils/dates';
import { getEffectiveDueDate } from '../utils/reminders';

interface CalendarViewProps {
  jobs: Job[];
  reminders: Reminder[];
  onSelectJob: (jobId: string) => void;
  onOpenAddModal: () => void;
}

interface CalendarEvent {
  id: string;
  jobId: string;
  dateStr: string;
  title: string;
  kind: 'deadline' | 'oa' | 'interview' | 'reminder';
  subtitle: string;
  overdue: boolean;
}

export function CalendarView({
  jobs,
  reminders,
  onSelectJob,
  onOpenAddModal,
}: CalendarViewProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [showFollowUps, setShowFollowUps] = useState(true);

  const today = todayStr();
  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    const push = (ev: CalendarEvent) => {
      const list = map.get(ev.dateStr) || [];
      list.push(ev);
      map.set(ev.dateStr, list);
    };

    for (const job of jobs) {
      if (job.deadlineDate && !['Rejected', 'Ghosted'].includes(job.status)) {
        const kind: CalendarEvent['kind'] =
          job.status === 'Interview'
            ? 'interview'
            : job.status === 'OA / Assessment'
              ? 'oa'
              : 'deadline';
        const label =
          kind === 'interview'
            ? 'Interview'
            : kind === 'oa'
              ? 'OA'
              : job.deadlineLabel || 'Deadline';
        push({
          id: `job_${job.id}`,
          jobId: job.id,
          dateStr: job.deadlineDate,
          title: `${label}: ${job.company}`,
          kind,
          subtitle: job.role,
          overdue: isOverdueDate(job.deadlineDate),
        });
      }
    }

    if (showFollowUps) {
      for (const r of reminders) {
        if (r.done || r.type === 'deadline') continue;
        const job = jobsById.get(r.jobId);
        if (!job) continue;
        const due = getEffectiveDueDate(r);
        push({
          id: `rem_${r.id}`,
          jobId: job.id,
          dateStr: due,
          title: r.type === 'stale' ? `Stale: ${job.company}` : `Follow up: ${job.company}`,
          kind: 'reminder',
          subtitle: job.role,
          overdue: isOverdueDate(due),
        });
      }
    }

    return map;
  }, [jobs, jobsById, reminders, showFollowUps]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const firstDay = new Date(viewYear, viewMonth, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];
  const prevDays = new Date(viewYear, viewMonth, 0).getDate();
  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - 1, prevDays - i);
    cells.push({ dateStr: toDateStr(d), day: d.getDate(), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(viewYear, viewMonth, day);
    cells.push({ dateStr: toDateStr(d), day, inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const nextIdx = cells.length - startWeekday - daysInMonth + 1;
    const d = new Date(viewYear, viewMonth + 1, nextIdx);
    cells.push({ dateStr: toDateStr(d), day: d.getDate(), inMonth: false });
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const d = new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(todayStr());
  };

  const selectedEvents = eventsByDate.get(selectedDate) || [];

  const eventStyle = (ev: CalendarEvent) => {
    if (ev.overdue) {
      return 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300';
    }
    switch (ev.kind) {
      case 'interview':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300';
      case 'oa':
        return 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
      case 'deadline':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 min-w-[160px]">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={showFollowUps}
            onChange={(e) => setShowFollowUps(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Show follow-up & stale reminders</span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4 items-start">
        {/* Month Grid */}
        <div className="xl:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div
                key={d}
                className="py-2.5 text-center text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {cells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.dateStr) || [];
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === today;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    if (!cell.inMonth) {
                      const [y, m] = cell.dateStr.split('-').map(Number);
                      setViewYear(y);
                      setViewMonth(m - 1);
                    }
                  }}
                  aria-label={`${formatDateWithYear(cell.dateStr)}, ${dayEvents.length} scheduled`}
                  className={`min-h-[84px] sm:min-h-[104px] p-1.5 sm:p-2 text-left align-top transition-colors flex flex-col gap-1 cursor-pointer ${
                    !cell.inMonth
                      ? 'bg-slate-50/60 text-slate-400 dark:bg-slate-950/40 dark:text-slate-600'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                  } ${
                    isSelected
                      ? 'bg-blue-50/50 ring-2 ring-inset ring-blue-600/70 dark:bg-blue-950/25 dark:ring-blue-500'
                      : ''
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums ${
                      isToday
                        ? 'bg-blue-600 font-semibold text-white'
                        : cell.inMonth
                          ? 'text-slate-700 dark:text-slate-300'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {cell.day}
                  </span>

                  <div className="hidden sm:flex flex-col gap-1 w-full">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${eventStyle(ev)}`}
                        title={`${ev.title} — ${ev.subtitle}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        +{dayEvents.length - 2} more
                      </span>
                    )}
                  </div>

                  {dayEvents.length > 0 && (
                    <div className="flex sm:hidden gap-1 mt-auto">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            ev.overdue
                              ? 'bg-red-600'
                              : ev.kind === 'interview'
                                ? 'bg-indigo-600'
                                : ev.kind === 'oa'
                                  ? 'bg-amber-500'
                                  : 'bg-blue-600'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {formatDateWithYear(selectedDate)}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {selectedEvents.length} {selectedEvents.length === 1 ? 'item' : 'items'} scheduled
          </p>

          <div className="mt-4 space-y-2.5">
            {selectedEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 px-3 text-center dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nothing scheduled on this day.
                </p>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add job deadline</span>
                </button>
              </div>
            ) : (
              selectedEvents.map((ev) => {
                const job = jobsById.get(ev.jobId);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectJob(ev.jobId)}
                    className="w-full rounded-lg border border-slate-200 p-3 text-left transition-colors hover:border-blue-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <p
                      className={`text-xs font-semibold ${
                        ev.overdue
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {ev.overdue ? 'Overdue · ' : ''}
                      {ev.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {ev.subtitle}
                    </p>
                    {job && (
                      <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                        Status: {STATUS_META[job.status].short}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              Interview
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              OA
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              Deadline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-600" />
              Overdue
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
