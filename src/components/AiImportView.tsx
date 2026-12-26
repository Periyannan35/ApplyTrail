import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Mail,
  Sparkles,
  FileText,
} from 'lucide-react';
import { Job, ParsedJobDraft, STATUS_META } from '../types';
import { parseEmailsBulkWithAi, parseJobWithAi } from '../services/aiService';
import { addDaysStr, todayStr } from '../utils/dates';

interface AiImportViewProps {
  jobs: Job[];
  onPrefillAddJob: (draft: ParsedJobDraft) => void;
  onBulkAddJobs: (drafts: ParsedJobDraft[]) => void;
}

const SAMPLE_SINGLE_TEXT = `From: talent@supabase.io
Subject: Thank you for applying — Frontend Engineer Intern at Supabase

Hi Alex,
Thanks for applying to the Frontend Engineer Intern role at Supabase (Remote). We review applications on a rolling basis and will share next steps within a week.
Role requires React, TypeScript, Tailwind CSS, PostgreSQL, and Next.js.
Stipend: $7,200 / mo.
Online assessment deadline: ${addDaysStr(todayStr(), 4)}.
Link: https://supabase.com/careers`;

const SAMPLE_BULK_EMAILS = `From: hiring@cloudflare.com
Subject: Online Assessment — Software Engineer Intern at Cloudflare
Please complete your HackerRank coding challenge for the Software Engineer Intern position at Cloudflare (Austin, TX / Hybrid) by ${addDaysStr(todayStr(), 3)}. Skills: TypeScript, Go, SQL, Distributed Systems.
---
From: no-reply@stripe.com
Subject: Thank you for applying to Software Engineering Intern at Stripe
We received your application for Software Engineering Intern at Stripe.
---
From: recruiting@anthropic.com
Subject: Interview Invitation — Full-Stack Intern at Anthropic
We would love to schedule a 45-minute technical interview for the Full-Stack Intern role in San Francisco, CA. Stipend: $9,500 / mo. Skills: Python, TypeScript, React, APIs.`;

function isDuplicate(draft: ParsedJobDraft, jobs: Job[]): boolean {
  const dc = draft.company.trim().toLowerCase();
  const dr = draft.role.trim().toLowerCase();
  if (!dc || !dr) return false;
  return jobs.some(
    (j) =>
      j.company.trim().toLowerCase() === dc && j.role.trim().toLowerCase() === dr
  );
}

export function AiImportView({
  jobs,
  onPrefillAddJob,
  onBulkAddJobs,
}: AiImportViewProps) {
  const [tab, setTab] = useState<'single' | 'bulk'>('single');
  const [singleText, setSingleText] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [loading, setLoading] = useState(false);

  const [singleResult, setSingleResult] = useState<{
    draft: ParsedJobDraft;
    source: 'ai' | 'local';
    note?: string;
  } | null>(null);

  const [bulkResults, setBulkResults] = useState<
    Array<{ draft: ParsedJobDraft; selected: boolean; duplicate: boolean }>
  >([]);
  const [bulkMeta, setBulkMeta] = useState<{ source: 'ai' | 'local'; note?: string } | null>(null);
  const [parseError, setParseError] = useState('');

  const handleParseSingle = async () => {
    if (!singleText.trim()) return;
    setLoading(true);
    setParseError('');
    try {
      const res = await parseJobWithAi(singleText);
      if (!res.data.company && !res.data.role) {
        setSingleResult(null);
        setParseError(
          'Could not detect a company or role from that text. Try pasting the full job description or email subject line.'
        );
      } else {
        setSingleResult({ draft: res.data, source: res.source, note: res.note });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleParseBulk = async () => {
    if (!bulkText.trim()) return;
    setLoading(true);
    setParseError('');
    try {
      const res = await parseEmailsBulkWithAi(bulkText);
      const mapped = res.items.map((draft) => {
        const dup = isDuplicate(draft, jobs);
        return { draft, selected: !dup, duplicate: dup };
      });
      setBulkResults(mapped);
      setBulkMeta({ source: res.source, note: res.note });
      if (mapped.length === 0) {
        setParseError(
          'No job emails detected. Separate multiple emails with "---" or include "From:" / "Subject:" headers.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const selectedBulkDrafts = bulkResults.filter((r) => r.selected).map((r) => r.draft);

  const handleImportSelected = () => {
    if (selectedBulkDrafts.length === 0) return;
    onBulkAddJobs(selectedBulkDrafts);
    setBulkResults([]);
    setBulkText('');
    setBulkMeta(null);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          AI Import & Email Sync
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Paste a job description or inbox emails to extract company, role, deadline, stipend, skills, and status automatically.
        </p>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setTab('single');
            setParseError('');
          }}
          className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'single'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Single JD / Email</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('bulk');
            setParseError('');
          }}
          className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'bulk'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          <span>Import from Email (Bulk)</span>
        </button>
      </div>

      {tab === 'single' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="single-ai-input"
                className="text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                Paste job description, confirmation, OA, interview, or offer text
              </label>
              <button
                type="button"
                onClick={() => setSingleText(SAMPLE_SINGLE_TEXT)}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer whitespace-nowrap"
              >
                Load sample
              </button>
            </div>

            <textarea
              id="single-ai-input"
              rows={8}
              value={singleText}
              onChange={(e) => setSingleText(e.target.value)}
              placeholder="Paste the full text here..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Extracts fields and pre-fills the Add Job form for one-click save.
              </span>
              <button
                type="button"
                onClick={handleParseSingle}
                disabled={loading || !singleText.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-default whitespace-nowrap"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{loading ? 'Extracting...' : 'Extract & pre-fill'}</span>
              </button>
            </div>
            {parseError && tab === 'single' && (
              <p
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
              >
                {parseError}
              </p>
            )}
          </div>

          {singleResult && (
            <div className="rounded-xl border border-blue-200 bg-white p-5 space-y-4 dark:border-blue-900/60 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Extracted details
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {singleResult.source === 'ai'
                      ? 'Extracted with AI'
                      : singleResult.note || 'Parsed locally'}
                  </p>
                </div>
                {isDuplicate(singleResult.draft, jobs) && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Possible duplicate already in tracker
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Company</span>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {singleResult.draft.company || 'Not detected'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Role</span>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {singleResult.draft.role || 'Not detected'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Suggested status</span>
                  <p className={`font-medium ${STATUS_META[singleResult.draft.status].text}`}>
                    {singleResult.draft.status}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Location</span>
                  <p className="text-slate-800 dark:text-slate-200">
                    {singleResult.draft.location || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Deadline / OA</span>
                  <p className="font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                    {singleResult.draft.deadlineDate || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Salary / Stipend</span>
                  <p className="text-slate-800 dark:text-slate-200">
                    {singleResult.draft.salary || '—'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Skills detected</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {singleResult.draft.skills.length > 0
                      ? singleResult.draft.skills.join(' · ')
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSingleResult(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => onPrefillAddJob(singleResult.draft)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Open in Add Job form</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="bulk-ai-input"
                className="text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                Paste multiple inbox emails (separated by --- or From: headers)
              </label>
              <button
                type="button"
                onClick={() => setBulkText(SAMPLE_BULK_EMAILS)}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer whitespace-nowrap"
              >
                Load sample inbox
              </button>
            </div>

            <textarea
              id="bulk-ai-input"
              rows={9}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Paste confirmation emails, OA invites, interviews, or rejections..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Duplicates (same company + role) are flagged before you add them.
              </span>
              <button
                type="button"
                onClick={handleParseBulk}
                disabled={loading || !bulkText.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-default whitespace-nowrap"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{loading ? 'Parsing emails...' : 'Parse emails'}</span>
              </button>
            </div>
            {parseError && tab === 'bulk' && (
              <p
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
              >
                {parseError}
              </p>
            )}
          </div>

          {bulkResults.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Found {bulkResults.length} job {bulkResults.length === 1 ? 'email' : 'emails'}
                  </h3>
                  {bulkMeta && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bulkMeta.source === 'ai'
                        ? 'Extracted with AI'
                        : bulkMeta.note || 'Parsed locally'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleImportSelected}
                  disabled={selectedBulkDrafts.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer disabled:cursor-default whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Add {selectedBulkDrafts.length} selected</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {bulkResults.map((row, idx) => (
                  <label
                    key={`${row.draft.company}-${idx}`}
                    className="flex items-start gap-3.5 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBulkResults((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, selected: checked } : item))
                        );
                      }}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-sm text-slate-900 dark:text-slate-100">
                          {row.draft.company || 'Unknown company'}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="text-sm text-slate-600 dark:text-slate-300">
                          {row.draft.role || 'Untitled role'}
                        </span>
                        {row.duplicate && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Duplicate detected
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-2">
                        <span className={`font-medium ${STATUS_META[row.draft.status].text}`}>
                          {row.draft.status}
                        </span>
                        {row.draft.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{row.draft.location}</span>
                          </>
                        )}
                        {row.draft.deadlineDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Due {row.draft.deadlineDate}</span>
                          </>
                        )}
                        {row.draft.salary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{row.draft.salary}</span>
                          </>
                        )}
                      </p>
                      {row.draft.skills.length > 0 && (
                        <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                          Skills: {row.draft.skills.join(', ')}
                        </p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
