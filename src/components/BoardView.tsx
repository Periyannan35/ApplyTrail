import React, { useMemo, useState } from 'react';
import { Plus, Calendar as CalendarIcon, ExternalLink } from 'lucide-react';
import {
  JOB_STATUSES,
  Job,
  JobStatus,
  PRIORITY_META,
  STATUS_META,
  UserSettings,
} from '../types';
import { formatRelativeDate, isOverdueDate } from '../utils/dates';
import { getSuggestedNextAction } from '../utils/reminders';
import { computeResumeMatchLocal } from '../utils/localAi';
import { getResumeProfileForJob } from '../utils/resumes';
import { safeExternalUrl } from '../utils/security';

interface BoardViewProps {
  jobs: Job[];
  searchQuery: string;
  settings: UserSettings;
  onMoveJob: (jobId: string, nextStatus: JobStatus) => void;
  onSelectJob: (jobId: string) => void;
  onOpenAddModal: (defaultStatus?: JobStatus) => void;
}

export function BoardView({
  jobs,
  searchQuery,
  settings,
  onMoveJob,
  onSelectJob,
  onOpenAddModal,
}: BoardViewProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<JobStatus | null>(null);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? jobs.filter(
          (j) =>
            j.company.toLowerCase().includes(q) ||
            j.role.toLowerCase().includes(q) ||
            j.location.toLowerCase().includes(q) ||
            j.skills.some((s) => s.toLowerCase().includes(q))
        )
      : jobs;
  }, [jobs, searchQuery]);

  const matchByJobId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeResumeMatchLocal> | null>();
    for (const job of jobs) {
      const resumeProfile = getResumeProfileForJob(job, settings);
      map.set(
        job.id,
        resumeProfile.skillsSummary.trim()
          ? computeResumeMatchLocal(resumeProfile.skillsSummary, job)
          : null
      );
    }
    return map;
  }, [jobs, settings]);

  const handleDragStart = (e: React.DragEvent, jobId: string) => {
    setDraggedId(jobId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', jobId);
  };

  const handleDragOver = (e: React.DragEvent, status: JobStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overColumn !== status) setOverColumn(status);
  };

  const handleDrop = (e: React.DragEvent, status: JobStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedId;
    setDraggedId(null);
    setOverColumn(null);
    if (id) {
      const existing = jobs.find((j) => j.id === id);
      if (existing && existing.status !== status) {
        onMoveJob(id, status);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Drag cards between columns to update status — reminders adjust automatically.
        </p>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          {filteredJobs.length} {filteredJobs.length === 1 ? 'application' : 'applications'}
        </span>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 thin-scroll -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {JOB_STATUSES.map((status) => {
          const columnJobs = filteredJobs
            .filter((j) => j.status === status)
            .sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank);
          const meta = STATUS_META[status];
          const isOver = overColumn === status;

          return (
            <section
              key={status}
              onDragOver={(e) => handleDragOver(e, status)}
              onDragLeave={(e) => {
                if (
                  overColumn === status &&
                  !e.currentTarget.contains(e.relatedTarget as Node | null)
                ) {
                  setOverColumn(null);
                }
              }}
              onDrop={(e) => handleDrop(e, status)}
              className={`flex w-[272px] shrink-0 flex-col rounded-xl border transition-colors ${
                isOver
                  ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/25'
                  : 'border-slate-200/80 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-900/50'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-3.5 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dot}`} aria-hidden="true" />
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {status}
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {columnJobs.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAddModal(status)}
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400 cursor-pointer"
                  aria-label={`Add job to ${status}`}
                  title={`Add to ${status}`}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {/* Cards */}
              <div className="flex-1 space-y-2.5 px-2.5 pb-3 min-h-[140px]">
                {columnJobs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 py-8 px-3 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
                    Drop a job here
                  </div>
                ) : (
                  columnJobs.map((job) => {
                    const overdue =
                      job.deadlineDate &&
                      !['Rejected', 'Ghosted'].includes(job.status) &&
                      isOverdueDate(job.deadlineDate);
                    const pm = PRIORITY_META[job.priority];
                    const next = getSuggestedNextAction(job);
                    const match = matchByJobId.get(job.id) ?? null;

                    return (
                      <article
                        key={job.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, job.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setOverColumn(null);
                        }}
                        onClick={() => onSelectJob(job.id)}
                        className={`group rounded-xl border bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-blue-300 dark:bg-slate-900 dark:hover:border-blue-700 cursor-pointer ${
                          draggedId === job.id
                            ? 'opacity-45 scale-[0.98]'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {job.company}
                          </h3>
                          {safeExternalUrl(job.jobLink) && (
                            <a
                              href={safeExternalUrl(job.jobLink)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                              aria-label={`Open job posting for ${job.company}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>

                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {job.role}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <span className={`h-1.5 w-1.5 rounded-full ${pm.dot}`} aria-hidden="true" />
                            <span className={pm.text}>{job.priority}</span>
                          </span>
                          {job.deadlineDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1 tabular-nums ${
                                  overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''
                                }`}
                              >
                                <CalendarIcon className="h-3 w-3" />
                                {overdue
                                  ? `Overdue (${formatRelativeDate(job.deadlineDate)})`
                                  : formatRelativeDate(job.deadlineDate)}
                              </span>
                            </>
                          )}
                          {match && match.matchedSkills.length + match.missingSkills.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                                {match.score}% match
                              </span>
                            </>
                          )}
                        </div>

                        <p className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {next.text}
                        </p>

                        {/* Quick move dropdown (always visible on touch, subtle on desktop hover/focus) */}
                        <div
                          className="mt-2 sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            aria-label={`Move ${job.company} to status`}
                            value={job.status}
                            onChange={(e) => onMoveJob(job.id, e.target.value as JobStatus)}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            {JOB_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                Move to: {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
