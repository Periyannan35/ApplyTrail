import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  JOB_STATUSES,
  JobStatus,
  PRIORITIES,
  ParsedJobDraft,
  Priority,
  ResumeVersion,
} from '../types';
import { todayStr } from '../utils/dates';
import { safeExternalUrl } from '../utils/security';

interface AddJobModalProps {
  open: boolean;
  defaultStatus?: JobStatus;
  prefill?: ParsedJobDraft | null;
  defaultResumeVersion?: string;
  resumeVersions?: ResumeVersion[];
  onClose: () => void;
  onSave: (payload: {
    company: string;
    role: string;
    jobLink: string;
    appliedDate: string;
    status: JobStatus;
    deadlineDate: string;
    notes: string;
    location: string;
    salary: string;
    priority: Priority;
    resumeVersion: string;
    description: string;
    skills: string[];
  }) => void;
}

export function AddJobModal({
  open,
  defaultStatus = 'Applied',
  prefill,
  defaultResumeVersion = '',
  resumeVersions = [],
  onClose,
  onSave,
}: AddJobModalProps) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [jobLink, setJobLink] = useState('');
  const [appliedDate, setAppliedDate] = useState(todayStr());
  const [status, setStatus] = useState<JobStatus>(defaultStatus);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [notes, setNotes] = useState('');
  const [showMore, setShowMore] = useState(false);

  const [location, setLocation] = useState('');
  const [salary, setSalary] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [resumeVersion, setResumeVersion] = useState(defaultResumeVersion);
  const [description, setDescription] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (prefill) {
      setCompany(prefill.company || '');
      setRole(prefill.role || '');
      setJobLink(prefill.jobLink || '');
      setAppliedDate(prefill.appliedDate || (prefill.status === 'Wishlist' ? '' : todayStr()));
      setStatus(prefill.status || defaultStatus);
      setDeadlineDate(prefill.deadlineDate || '');
      setNotes(prefill.notes || '');
      setLocation(prefill.location || '');
      setSalary(prefill.salary || '');
      setPriority('Medium');
      setResumeVersion(defaultResumeVersion);
      setDescription(prefill.rawText || '');
      setSkillsText(prefill.skills.join(', '));
      setShowMore(Boolean(prefill.location || prefill.salary || prefill.skills.length > 0));
    } else {
      setCompany('');
      setRole('');
      setJobLink('');
      setAppliedDate(defaultStatus === 'Wishlist' ? '' : todayStr());
      setStatus(defaultStatus);
      setDeadlineDate('');
      setNotes('');
      setLocation('');
      setSalary('');
      setPriority('Medium');
      setResumeVersion(defaultResumeVersion);
      setDescription('');
      setSkillsText('');
      setShowMore(false);
    }
  }, [open, prefill, defaultStatus, defaultResumeVersion]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) {
      setError('Company and Role are required.');
      return;
    }
    const trimmedLink = jobLink.trim();
    if (trimmedLink && !safeExternalUrl(trimmedLink)) {
      setError('Job link must start with http:// or https://.');
      return;
    }
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onSave({
      company: company.trim(),
      role: role.trim(),
      jobLink: trimmedLink,
      appliedDate,
      status,
      deadlineDate,
      notes: notes.trim(),
      location: location.trim(),
      salary: salary.trim(),
      priority,
      resumeVersion: resumeVersion.trim(),
      description: description.trim(),
      skills,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-job-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 max-h-[92vh] overflow-y-auto thin-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="add-job-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {prefill ? 'Confirm imported job' : 'Add job application'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Only Company and Role are required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company <span className="text-red-500">*</span>
              </label>
              <input
                autoFocus
                type="text"
                value={company}
                onChange={(e) => {
                  setCompany(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g., Stripe"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g., SWE Intern"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Job link
            </label>
            <input
              type="url"
              value={jobLink}
              onChange={(e) => setJobLink(e.target.value)}
              placeholder="https://company.com/careers/..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as JobStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Applied date
              </label>
              <input
                type="date"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deadline / OA
              </label>
              <input
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Referral name, next step, or quick reminder..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Optional Details Accordion */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>{showMore ? 'Hide extra details' : 'Add location, salary, priority, or skills'}</span>
            </button>

            {showMore && (
              <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Remote / SF"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Salary / Stipend
                    </label>
                    <input
                      type="text"
                      value={salary}
                      onChange={(e) => setSalary(e.target.value)}
                      placeholder="$7,500 / mo"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Resume version
                  </label>
                  <input
                    type="text"
                    list="add-job-resume-versions"
                    value={resumeVersion}
                    onChange={(e) => setResumeVersion(e.target.value)}
                    placeholder="SWE_Resume_v3.pdf"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {resumeVersions.length > 0 && (
                    <datalist id="add-job-resume-versions">
                      {resumeVersions.map((v) => (
                        <option key={v.id} value={v.name} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Skills (comma separated)
                  </label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="React, TypeScript, SQL"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Job description (for Resume Match & Interview Prep)
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Paste job description text..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Save job
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
