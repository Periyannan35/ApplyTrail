import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  LogOut,
  Moon,
  Plus,
  Star,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { Job, ResumeVersion, UserSettings } from '../types';
import { exportJobsToCsv } from '../utils/csv';
import { computeResumeStats } from '../utils/resumes';
import { makeId } from '../utils/dates';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  email: string;
  jobs: Job[];
  settings: UserSettings;
  aiConfigured: boolean | null;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onRenameResumeVersion?: (oldName: string, newName: string) => void;
  onClearSampleData: () => void;
  onResetWorkspace: () => void;
  onImportCsvFile: (file: File) => void;
  onRestoreBackupFile: (file: File) => void;
  onExportBackup: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  email,
  jobs,
  settings,
  aiConfigured,
  onUpdateSettings,
  onRenameResumeVersion,
  onClearSampleData,
  onResetWorkspace,
  onImportCsvFile,
  onRestoreBackupFile,
  onExportBackup,
  onSignOut,
}: SettingsViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [newName, setNewName] = useState('');
  const [newFocus, setNewFocus] = useState('');
  const [newSkills, setNewSkills] = useState('');
  const [addError, setAddError] = useState('');
  const [nameDraft, setNameDraft] = useState<string>(settings.resumeVersions[0]?.name || '');
  const [renameError, setRenameError] = useState('');
  const [showAddResume, setShowAddResume] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(
    settings.resumeVersions[0]?.id || null
  );

  const csvFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);

  const sampleCount = jobs.filter((j) => j.isSample).length;
  const resumeStats = useMemo(
    () => computeResumeStats(jobs, settings.resumeVersions || []),
    [jobs, settings.resumeVersions]
  );

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleField = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    onUpdateSettings({ [key]: value });
    flashSaved();
  };

  const handleUpdateVersion = (id: string, patch: Partial<ResumeVersion>) => {
    const previous = settings.resumeVersions.find((v) => v.id === id);
    const next = settings.resumeVersions.map((v) =>
      v.id === id ? { ...v, ...patch, updatedAt: new Date().toISOString() } : v
    );
    const updatedTarget = next.find((v) => v.id === id);
    const isDefault = Boolean(previous && previous.name === settings.defaultResumeVersion);

    onUpdateSettings({
      resumeVersions: next,
      ...(isDefault && updatedTarget
        ? {
            defaultResumeVersion: updatedTarget.name,
            resumeSummary: updatedTarget.skillsSummary,
          }
        : {}),
    });
    if (
      previous &&
      typeof patch.name === 'string' &&
      patch.name.trim() &&
      patch.name.trim() !== previous.name.trim()
    ) {
      onRenameResumeVersion?.(previous.name, patch.name);
    }
    flashSaved();
  };

  const handleSetDefault = (version: ResumeVersion) => {
    onUpdateSettings({
      defaultResumeVersion: version.name,
      resumeSummary: version.skillsSummary,
    });
    flashSaved();
  };

  const toggleExpanded = (version: ResumeVersion) => {
    setRenameError('');
    if (expandedId === version.id) {
      setExpandedId(null);
    } else {
      setExpandedId(version.id);
      setNameDraft(version.name);
    }
  };

  const commitVersionRename = (version: ResumeVersion) => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setRenameError('Version name cannot be empty.');
      setNameDraft(version.name);
      return;
    }
    const lower = trimmed.toLowerCase();
    if (lower === version.name.trim().toLowerCase()) {
      setRenameError('');
      if (nameDraft !== version.name) setNameDraft(version.name);
      return;
    }
    const duplicate = settings.resumeVersions.some(
      (v) => v.id !== version.id && v.name.trim().toLowerCase() === lower
    );
    if (duplicate) {
      setRenameError('Another resume version already uses this name.');
      return;
    }
    setRenameError('');
    handleUpdateVersion(version.id, { name: trimmed });
  };

  const handleDeleteVersion = (id: string) => {
    if (settings.resumeVersions.length <= 1) return;
    const remaining = settings.resumeVersions.filter((v) => v.id !== id);
    const removed = settings.resumeVersions.find((v) => v.id === id);
    const needsNewDefault = removed?.name === settings.defaultResumeVersion;
    onUpdateSettings({
      resumeVersions: remaining,
      ...(needsNewDefault
        ? {
            defaultResumeVersion: remaining[0].name,
            resumeSummary: remaining[0].skillsSummary,
          }
        : {}),
    });
    if (expandedId === id) {
      setExpandedId(remaining[0]?.id || null);
      setNameDraft(remaining[0]?.name || '');
      setRenameError('');
    }
    flashSaved();
  };

  const handleAddVersion = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      setAddError('Enter a name for this resume version.');
      return;
    }
    const duplicate = settings.resumeVersions.some(
      (v) => v.name.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (duplicate) {
      setAddError('A resume version with this name already exists.');
      return;
    }
    const created: ResumeVersion = {
      id: makeId('rv'),
      name: cleaned,
      focus: newFocus.trim() || 'General',
      skillsSummary: newSkills.trim(),
      updatedAt: new Date().toISOString(),
    };
    onUpdateSettings({
      resumeVersions: [...settings.resumeVersions, created],
    });
    setNewName('');
    setNewFocus('');
    setNewSkills('');
    setAddError('');
    setShowAddResume(false);
    setExpandedId(created.id);
    setNameDraft(created.name);
    setRenameError('');
    flashSaved();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Settings
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage resume versions, automatic reminders, offline install, and backups.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <Check className="h-3.5 w-3.5" />
            Saved
          </span>
        )}
      </div>

      {/* Multiple Resume Versions & Performance Tracking */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Resume versions & performance
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Save multiple resumes with their skills. Jobs match against the exact version you used and track response rates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddResume((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add resume</span>
          </button>
        </div>

        {showAddResume && (
          <form
            onSubmit={handleAddVersion}
            className="rounded-xl bg-slate-50 p-4 space-y-3 border border-slate-200 dark:bg-slate-950/60 dark:border-slate-800"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Resume filename / label *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (addError) setAddError('');
                  }}
                  placeholder="e.g., Backend_Resume_v1.pdf"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                {addError && (
                  <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                    {addError}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target focus
                </label>
                <input
                  type="text"
                  value={newFocus}
                  onChange={(e) => setNewFocus(e.target.value)}
                  placeholder="e.g., Backend / Distributed Systems"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Skills & summary for this resume
              </label>
              <textarea
                rows={3}
                value={newSkills}
                onChange={(e) => setNewSkills(e.target.value)}
                placeholder="Paste skills and key experience highlights..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddResume(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Save version
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden dark:divide-slate-800 dark:border-slate-800">
          {resumeStats.map(({ version, totalJobs, submitted, interviews, offers, responseRate }) => {
            const isDefault = version.name === settings.defaultResumeVersion;
            const isOpen = expandedId === version.id;

            return (
              <div key={version.id} className="bg-white dark:bg-slate-900">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(version)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {version.name}
                      </span>
                      {isDefault && (
                        <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {version.focus || 'General'} · {totalJobs} jobs · {submitted} sent · {interviews} interviews · {offers} offers ·{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {responseRate}% response
                      </span>
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(version)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <Star className="h-3 w-3" />
                        <span>Set default</span>
                      </button>
                    )}
                    {settings.resumeVersions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteVersion(version.id)}
                        aria-label={`Delete ${version.name}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Version name
                        </label>
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={(e) => {
                            setNameDraft(e.target.value);
                            if (renameError) setRenameError('');
                          }}
                          onBlur={() => commitVersionRename(version)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitVersionRename(version);
                            } else if (e.key === 'Escape') {
                              setNameDraft(version.name);
                              setRenameError('');
                            }
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        {renameError && (
                          <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                            {renameError}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Role focus
                        </label>
                        <input
                          type="text"
                          value={version.focus}
                          onChange={(e) => handleUpdateVersion(version.id, { focus: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Skills & summary (used for match % on jobs using this resume)
                      </label>
                      <textarea
                        rows={4}
                        value={version.skillsSummary}
                        onChange={(e) =>
                          handleUpdateVersion(version.id, { skillsSummary: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Display name (used in follow-up email sign-off)
          </label>
          <input
            type="text"
            value={settings.displayName}
            onChange={(e) => handleField('displayName', e.target.value)}
            className="w-full sm:max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </section>

      {/* Preferences & Reminders */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Reminders, appearance & offline app
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Auto follow-up after (days)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.followUpDays}
              onChange={(e) =>
                handleField('followUpDays', Math.max(1, Math.min(60, Number(e.target.value) || 7)))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Flag stale applications after (days)
            </label>
            <input
              type="number"
              min={3}
              max={90}
              value={settings.staleDays}
              onChange={(e) =>
                handleField('staleDays', Math.max(3, Math.min(90, Number(e.target.value) || 14)))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Dark mode</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between crisp light canvas and dark slate theme.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => handleField('darkMode', !settings.darkMode)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              {settings.darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{settings.darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {aiConfigured !== null && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            AI parsing mode:{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {aiConfigured
                ? 'AI server integration active'
                : 'Smart local parser active (configure AI_API_KEY on the server for enhanced extraction)'}
            </span>
          </div>
        )}
      </section>

      {/* Data, Backup & Account */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Backup, CSV & account
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Signed in as <span className="font-medium text-slate-800 dark:text-slate-200">{email}</span>. Data is stored locally in this browser (ready to swap for Firebase or Supabase later). Use JSON backup to move your full workspace between devices anytime.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>Backup JSON</span>
          </button>

          <input
            ref={backupFileRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onRestoreBackupFile(file);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Restore JSON</span>
          </button>

          <button
            type="button"
            onClick={() => exportJobsToCsv(jobs)}
            disabled={jobs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV ({jobs.length})</span>
          </button>

          <input
            ref={csvFileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportCsvFile(file);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => csvFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import CSV</span>
          </button>

          {sampleCount > 0 && (
            <button
              type="button"
              onClick={onClearSampleData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear sample data ({sampleCount})</span>
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out of workspace</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs font-medium text-red-600 hover:underline dark:text-red-400 cursor-pointer"
            >
              Delete all jobs in workspace
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 dark:text-red-400">Are you sure?</span>
              <button
                type="button"
                onClick={() => {
                  onResetWorkspace();
                  setConfirmReset(false);
                }}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
              >
                Delete all
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      <footer className="pt-2 pb-4 text-center text-xs text-slate-400 dark:text-slate-500">
        Built by <span className="font-medium text-slate-600 dark:text-slate-300">Vaelqir</span> ·{' '}
        <a
          href="mailto:vaelqir.designs@gmail.com"
          className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          vaelqir.designs@gmail.com
        </a>
      </footer>
    </div>
  );
}
