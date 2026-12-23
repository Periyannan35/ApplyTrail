import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import {
  JOB_STATUSES,
  Job,
  JobStatus,
  PRIORITY_META,
  STATUS_META,
  UserSettings,
} from '../types';
import {
  daysBetween,
  formatRelativeDate,
  formatShortDate,
  isOverdueDate,
  isoToLocalDateStr,
  todayStr,
} from '../utils/dates';
import { computeResumeMatchLocal } from '../utils/localAi';
import { getResumeProfileForJob } from '../utils/resumes';
import { exportJobsToCsv } from '../utils/csv';
import { safeExternalUrl } from '../utils/security';
import { QuickAddBar } from './QuickAddBar';

interface JobsTableViewProps {
  jobs: Job[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  settings: UserSettings;
  onSelectJob: (jobId: string) => void;
  onMoveJob: (jobId: string, status: JobStatus) => void;
  onQuickCreate: (company: string, role: string) => void;
  onOpenAddModal: () => void;
  onImportCsvFile: (file: File) => void;
}

type DateFilter = 'all' | 'week' | 'month' | 'upcoming';
type SortKey = 'newest' | 'deadline' | 'priority';

export function JobsTableView({
  jobs,
  searchQuery,
  onSearchChange,
  settings,
  onSelectJob,
  onMoveJob,
  onQuickCreate,
  onOpenAddModal,
  onImportCsvFile,
}: JobsTableViewProps) {
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'ALL'>('ALL');
  const [companyFilter, setCompanyFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const companies = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.company))).sort((a, b) => a.localeCompare(b)),
    [jobs]
  );

  const statusCounts = useMemo(() => {
    const counts = new Map<JobStatus, number>();
    for (const j of jobs) {
      counts.set(j.status, (counts.get(j.status) ?? 0) + 1);
    }
    return counts;
  }, [jobs]);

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

  const filtered = useMemo(() => {
    const today = todayStr();
    const q = searchQuery.trim().toLowerCase();

    return jobs
      .filter((j) => {
        if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
        if (companyFilter !== 'ALL' && j.company !== companyFilter) return false;
        if (dateFilter === 'week') {
          const ref = j.appliedDate || isoToLocalDateStr(j.createdAt);
          const diff = daysBetween(ref, today);
          if (diff < 0 || diff > 7) return false;
        } else if (dateFilter === 'month') {
          const ref = j.appliedDate || isoToLocalDateStr(j.createdAt);
          const diff = daysBetween(ref, today);
          if (diff < 0 || diff > 30) return false;
        } else if (dateFilter === 'upcoming') {
          if (!j.deadlineDate || daysBetween(today, j.deadlineDate) < 0) return false;
        }
        if (q) {
          const hay = `${j.company} ${j.role} ${j.location} ${j.status} ${j.notes} ${j.skills.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'deadline') {
          if (!a.deadlineDate && !b.deadlineDate) return 0;
          if (!a.deadlineDate) return 1;
          if (!b.deadlineDate) return -1;
          return a.deadlineDate.localeCompare(b.deadlineDate);
        }
        if (sortBy === 'priority') {
          return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
        }
        // newest
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [jobs, searchQuery, statusFilter, companyFilter, dateFilter, sortBy]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <QuickAddBar onQuickCreate={onQuickCreate} />

      {/* Mobile Search */}
      <div className="relative md:hidden">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search company, role, or skill..."
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Filters + Actions Row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as JobStatus | 'ALL')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <option value="ALL">All statuses ({jobs.length})</option>
            {JOB_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s} ({statusCounts.get(s) ?? 0})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by company"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <option value="ALL">All companies</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Any date</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
            <option value="upcoming">Upcoming deadlines</option>
          </select>

          <select
            aria-label="Sort jobs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <option value="newest">Sort: Newest</option>
            <option value="deadline">Sort: Deadline</option>
            <option value="priority">Sort: Priority</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => exportJobsToCsv(jobs)}
            disabled={jobs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Table / Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {jobs.length === 0 ? 'No applications yet' : 'No matching applications'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {jobs.length === 0
              ? 'Add your first role to start tracking your pipeline.'
              : 'Try adjusting your search or clearing the active filters.'}
          </p>
          {jobs.length === 0 ? (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Job</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setCompanyFilter('ALL');
                setDateFilter('all');
                onSearchChange('');
              }}
              className="mt-4 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {filtered.length} of {jobs.length} {jobs.length === 1 ? 'application' : 'applications'}
            </span>
          </div>

          {/* Mobile Card Stack (no horizontal table scrolling on phones) */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((job) => {
              const overdue =
                job.deadlineDate &&
                !['Rejected', 'Ghosted'].includes(job.status) &&
                isOverdueDate(job.deadlineDate);
              const pm = PRIORITY_META[job.priority];
              const sm = STATUS_META[job.status];
              const match = matchByJobId.get(job.id) ?? null;
              const safeLink = safeExternalUrl(job.jobLink);

              return (
                <article
                  key={`m_${job.id}`}
                  onClick={() => onSelectJob(job.id)}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {job.company}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {job.role}
                      </p>
                    </div>
                    {safeLink && (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                        aria-label={`Open ${job.company} job link`}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <span className={`h-2 w-2 rounded-full ${pm.dot}`} aria-hidden="true" />
                      <span className={pm.text}>{job.priority}</span>
                    </span>
                    {job.deadlineDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`tabular-nums ${
                            overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''
                          }`}
                        >
                          {overdue ? 'Overdue · ' : 'Due '}
                          {formatRelativeDate(job.deadlineDate)}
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

                  <div onClick={(e) => e.stopPropagation()}>
                    <select
                      aria-label={`Status for ${job.company}`}
                      value={job.status}
                      onChange={(e) => onMoveJob(job.id, e.target.value as JobStatus)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium ${sm.bgSoft} ${sm.text} ${sm.border}`}
                    >
                      {JOB_STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">Company & Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Applied</th>
                  <th className="py-3 px-3">Deadline / OA</th>
                  <th className="py-3 px-3 text-right">Match</th>
                  <th className="py-3 pl-3 pr-5 text-right">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {filtered.map((job) => {
                  const overdue =
                    job.deadlineDate &&
                    !['Rejected', 'Ghosted'].includes(job.status) &&
                    isOverdueDate(job.deadlineDate);
                  const pm = PRIORITY_META[job.priority];
                  const sm = STATUS_META[job.status];
                  const match = matchByJobId.get(job.id) ?? null;

                  return (
                    <tr
                      key={job.id}
                      onClick={() => onSelectJob(job.id)}
                      className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {job.company}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span className="truncate max-w-[260px]">{job.role}</span>
                          {job.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[140px]">{job.location}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          aria-label={`Status for ${job.company}`}
                          value={job.status}
                          onChange={(e) => onMoveJob(job.id, e.target.value as JobStatus)}
                          className={`rounded-md border px-2 py-1 text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${sm.bgSoft} ${sm.text} ${sm.border}`}
                        >
                          {JOB_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span className={`h-2 w-2 rounded-full ${pm.dot}`} aria-hidden="true" />
                          <span className={pm.text}>{job.priority}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3 text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(job.appliedDate)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {job.deadlineDate ? (
                          <div className="text-xs tabular-nums">
                            <span
                              className={
                                overdue
                                  ? 'font-semibold text-red-600 dark:text-red-400'
                                  : 'text-slate-700 dark:text-slate-300'
                              }
                            >
                              {overdue ? 'Overdue · ' : ''}
                              {formatRelativeDate(job.deadlineDate)}
                            </span>
                            <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                              {formatShortDate(job.deadlineDate)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                        {match && match.matchedSkills.length + match.missingSkills.length > 0 ? (
                          <span
                            className={
                              match.score >= 70
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : match.score >= 40
                                  ? 'font-medium text-blue-700 dark:text-blue-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {match.score}%
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600">—</span>
                        )}
                      </td>

                      <td
                        className="py-3 pl-3 pr-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {safeExternalUrl(job.jobLink) ? (
                          <a
                            href={safeExternalUrl(job.jobLink)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                            aria-label={`Open ${job.company} job link`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}
    </div>
  );
}
