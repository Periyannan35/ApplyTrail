import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  FollowUpEmailResult,
  InterviewPrepResult,
  JOB_STATUSES,
  Job,
  JobStatus,
  PRIORITIES,
  PRIORITY_META,
  Priority,
  ResumeMatchResult,
  STATUS_META,
  UserSettings,
} from '../types';
import { formatIsoTime, isOverdueDate } from '../utils/dates';
import { getSuggestedNextAction } from '../utils/reminders';
import { computeResumeMatchLocal } from '../utils/localAi';
import { getResumeProfileForJob } from '../utils/resumes';
import {
  computeResumeMatchWithAi,
  generateFollowUpEmail,
  generateInterviewPrep,
} from '../services/aiService';
import { safeExternalUrl } from '../utils/security';

interface JobDetailDrawerProps {
  job: Job | null;
  settings: UserSettings;
  onClose: () => void;
  onUpdateJob: (jobId: string, patch: Partial<Job>) => void;
  onMoveJob: (jobId: string, nextStatus: JobStatus) => void;
  onDeleteJob: (jobId: string) => void;
}

export function JobDetailDrawer({
  job,
  settings,
  onClose,
  onUpdateJob,
  onMoveJob,
  onDeleteJob,
}: JobDetailDrawerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailResult, setEmailResult] = useState<FollowUpEmailResult | null>(null);
  const [emailType, setEmailType] = useState<'auto' | 'follow-up' | 'thank-you' | 'intro'>('auto');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copyError, setCopyError] = useState('');

  const [prepLoading, setPrepLoading] = useState(false);
  const [prepResult, setPrepResult] = useState<InterviewPrepResult | null>(null);

  const [deepMatchLoading, setDeepMatchLoading] = useState(false);
  const [deepMatch, setDeepMatch] = useState<ResumeMatchResult | null>(null);
  const [skillsDraft, setSkillsDraft] = useState('');
  const activeJobIdRef = useRef<string | null>(job?.id ?? null);

  useEffect(() => {
    activeJobIdRef.current = job?.id ?? null;
    setConfirmDelete(false);
    setEmailResult(null);
    setPrepResult(null);
    setDeepMatch(null);
    setEmailLoading(false);
    setPrepLoading(false);
    setDeepMatchLoading(false);
    setCopiedEmail(false);
    setCopyError('');
    setSkillsDraft(job ? job.skills.join(', ') : '');
  }, [job?.id]);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  if (!job) return null;

  const nextAction = getSuggestedNextAction(job);
  const overdue =
    job.deadlineDate &&
    !['Rejected', 'Ghosted'].includes(job.status) &&
    isOverdueDate(job.deadlineDate);

  const activeResume = getResumeProfileForJob(job, settings);
  const localMatch = computeResumeMatchLocal(activeResume.skillsSummary, job);
  const shownMatch = deepMatch || localMatch;

  const handleGenerateEmail = async () => {
    const reqJobId = job.id;
    setEmailLoading(true);
    setCopiedEmail(false);
    try {
      const res = await generateFollowUpEmail(job, settings.displayName, emailType);
      if (activeJobIdRef.current === reqJobId) {
        setEmailResult(res);
      }
    } finally {
      if (activeJobIdRef.current === reqJobId) {
        setEmailLoading(false);
      }
    }
  };

  const handleCopyEmail = async () => {
    if (!emailResult) return;
    setCopyError('');
    const text = `Subject: ${emailResult.subject}\n\n${emailResult.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
          setCopiedEmail(true);
          window.setTimeout(() => setCopiedEmail(false), 2000);
        } else {
          setCopyError('Copy blocked by browser — select text manually.');
        }
      } catch {
        setCopyError('Copy blocked by browser — select text manually.');
      }
    }
  };

  const handleGeneratePrep = async () => {
    const reqJobId = job.id;
    setPrepLoading(true);
    try {
      const res = await generateInterviewPrep(job);
      if (activeJobIdRef.current === reqJobId) {
        setPrepResult(res);
      }
    } finally {
      if (activeJobIdRef.current === reqJobId) {
        setPrepLoading(false);
      }
    }
  };

  const handleRunDeepMatch = async () => {
    const reqJobId = job.id;
    setDeepMatchLoading(true);
    try {
      const res = await computeResumeMatchWithAi(activeResume.skillsSummary, job);
      if (activeJobIdRef.current === reqJobId) {
        setDeepMatch(res);
      }
    } finally {
      if (activeJobIdRef.current === reqJobId) {
        setDeepMatchLoading(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${job.company} details`}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl border-l border-slate-200 dark:bg-slate-900 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0 flex-1 space-y-1">
            <input
              type="text"
              value={job.company}
              onChange={(e) => onUpdateJob(job.id, { company: e.target.value })}
              aria-label="Company name"
              className="w-full bg-transparent font-display text-xl font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600/40 rounded px-1 -ml-1 dark:text-slate-100"
            />
            <input
              type="text"
              value={job.role}
              onChange={(e) => onUpdateJob(job.id, { role: e.target.value })}
              aria-label="Role title"
              className="w-full bg-transparent text-sm text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-600/40 rounded px-1 -ml-1 dark:text-slate-400"
            />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {safeExternalUrl(job.jobLink) && (
              <a
                href={safeExternalUrl(job.jobLink)!}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                title="Open job link"
                aria-label={`Open job posting for ${job.company}`}
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail panel"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 thin-scroll">
          {/* AI Next Action Callout */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3.5 dark:border-blue-900/60 dark:bg-blue-950/35">
            <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
              Suggested next action
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
              {nextAction.text}
            </p>
          </div>

          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={job.status}
                onChange={(e) => onMoveJob(job.id, e.target.value as JobStatus)}
                className={`w-full rounded-lg border px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${STATUS_META[job.status].bgSoft} ${STATUS_META[job.status].text} ${STATUS_META[job.status].border}`}
              >
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Priority
              </label>
              <div className="flex items-center gap-2">
                {PRIORITIES.map((p) => {
                  const active = job.priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onUpdateJob(job.id, { priority: p as Priority })}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${PRIORITY_META[p].dot}`} />
                      <span>{p}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Applied date
              </label>
              <input
                type="date"
                value={job.appliedDate}
                onChange={(e) => onUpdateJob(job.id, { appliedDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Deadline / OA / Interview{' '}
                {overdue && <span className="text-red-600 dark:text-red-400 font-semibold">(Overdue)</span>}
              </label>
              <input
                type="date"
                value={job.deadlineDate}
                onChange={(e) => onUpdateJob(job.id, { deadlineDate: e.target.value })}
                className={`w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums focus:outline-none dark:bg-slate-950 ${
                  overdue
                    ? 'border-red-400 text-red-700 dark:border-red-700 dark:text-red-400'
                    : 'border-slate-200 text-slate-900 focus:border-blue-600 dark:border-slate-700 dark:text-slate-100'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Location
              </label>
              <input
                type="text"
                value={job.location}
                onChange={(e) => onUpdateJob(job.id, { location: e.target.value })}
                placeholder="San Francisco / Remote"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Salary / Stipend
              </label>
              <input
                type="text"
                value={job.salary}
                onChange={(e) => onUpdateJob(job.id, { salary: e.target.value })}
                placeholder="$8,000 / mo"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Resume version used
              </label>
              <input
                type="text"
                list="drawer-resume-versions"
                value={job.resumeVersion}
                onChange={(e) => {
                  setDeepMatch(null);
                  onUpdateJob(job.id, { resumeVersion: e.target.value });
                }}
                placeholder="SWE_Resume_v3.pdf"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {settings.resumeVersions.length > 0 && (
                <datalist id="drawer-resume-versions">
                  {settings.resumeVersions.map((v) => (
                    <option key={v.id} value={v.name} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Job link
              </label>
              <input
                type="url"
                value={job.jobLink}
                onChange={(e) => onUpdateJob(job.id, { jobLink: e.target.value })}
                placeholder="https://..."
                aria-invalid={Boolean(job.jobLink.trim() && !safeExternalUrl(job.jobLink))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {job.jobLink.trim() && !safeExternalUrl(job.jobLink) && (
                <p role="alert" className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Link must start with http:// or https:// to open safely.
                </p>
              )}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={job.notes}
              onChange={(e) => onUpdateJob(job.id, { notes: e.target.value })}
              placeholder="Interviewer names, feedback, referral context..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Skills + JD */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Required skills (comma separated)
              </label>
              <input
                type="text"
                value={skillsDraft}
                onChange={(e) => {
                  setSkillsDraft(e.target.value);
                  setDeepMatch(null);
                  onUpdateJob(job.id, {
                    skills: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  });
                }}
                placeholder="TypeScript, React, SQL..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Job description
              </label>
              <textarea
                rows={4}
                value={job.description}
                onChange={(e) => {
                  setDeepMatch(null);
                  onUpdateJob(job.id, { description: e.target.value });
                }}
                placeholder="Paste the job description to unlock sharper Resume Match and Interview Prep..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </div>
          </div>

          {/* Resume Match */}
          <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Resume match
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Matched against <span className="font-medium text-slate-700 dark:text-slate-300">{activeResume.name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunDeepMatch}
                disabled={deepMatchLoading || !activeResume.skillsSummary.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {deepMatchLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                )}
                <span>Deep match</span>
              </button>
            </div>

            {activeResume.skillsSummary.trim() ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {shownMatch.score}%
                  </span>
                  <div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all"
                      style={{ width: `${shownMatch.score}%` }}
                    />
                  </div>
                </div>
                {shownMatch.matchedSkills.length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">Matched:</span>{' '}
                    {shownMatch.matchedSkills.join(', ')}
                  </p>
                )}
                {shownMatch.missingSkills.length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-amber-700 dark:text-amber-400">Missing:</span>{' '}
                    {shownMatch.missingSkills.join(', ')}
                  </p>
                )}
                {shownMatch.suggestion && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {shownMatch.suggestion}
                  </p>
                )}
                {shownMatch.note && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {shownMatch.note}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your skills summary in Settings to see automatic match percentages.
              </p>
            )}
          </section>

          {/* AI Follow-Up Email Generator */}
          <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI follow-up email
              </h3>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Email type"
                  value={emailType}
                  onChange={(e) =>
                    setEmailType(e.target.value as 'auto' | 'follow-up' | 'thank-you' | 'intro')
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                >
                  <option value="auto">Auto tone</option>
                  <option value="follow-up">Follow-up</option>
                  <option value="thank-you">Thank-you</option>
                  <option value="intro">Cold intro</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateEmail}
                  disabled={emailLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {emailLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  <span>Generate</span>
                </button>
              </div>
            </div>

            {emailResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {emailResult.subject}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {emailResult.body}
                </pre>
                {copyError && (
                  <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400">
                    {copyError}
                  </p>
                )}
                {emailResult.note && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {emailResult.note}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* AI Interview Prep */}
          <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI interview prep
              </h3>
              <button
                type="button"
                onClick={handleGeneratePrep}
                disabled={prepLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                {prepLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                )}
                <span>Generate 5 questions</span>
              </button>
            </div>

            {prepResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4 dark:border-slate-800 dark:bg-slate-950">
                <ol className="space-y-3 list-decimal list-inside">
                  {prepResult.questions.map((item, i) => (
                    <li key={i} className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">
                      <span className="font-medium">{item.question}</span>
                      <p className="mt-0.5 pl-4 text-slate-500 dark:text-slate-400">{item.hint}</p>
                    </li>
                  ))}
                </ol>
                {prepResult.topics.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Key topics to revise
                    </p>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      {prepResult.topics.join(' · ')}
                    </p>
                  </div>
                )}
                {prepResult.quickTip && (
                  <p className="text-xs text-blue-700 dark:text-blue-400">
                    Tip: {prepResult.quickTip}
                  </p>
                )}
                {prepResult.note && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {prepResult.note}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Status Timeline */}
          <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Status timeline
            </h3>
            <div className="space-y-2.5">
              {[...job.timeline].reverse().map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {entry.from ? `${entry.from} → ${entry.to}` : `Added as ${entry.to}`}
                    </span>
                    {entry.note && (
                      <p className="text-slate-500 dark:text-slate-400">{entry.note}</p>
                    )}
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                    {formatIsoTime(entry.at)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer Delete Action */}
        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete job</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 dark:text-red-400">Delete permanently?</span>
              <button
                type="button"
                onClick={() => {
                  onDeleteJob(job.id);
                  onClose();
                }}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
