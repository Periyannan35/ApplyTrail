import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Job,
  JobStatus,
  ParsedJobDraft,
  Priority,
  Reminder,
  SyncState,
  UserSettings,
  ViewId,
  WorkspaceData,
} from './types';
import {
  exportWorkspaceBackup,
  parseWorkspaceBackup,
  workspaceRepository,
} from './services/storage';
import { checkAiAvailability } from './services/aiService';
import { addDaysStr, daysBetween, makeId, todayStr } from './utils/dates';
import { getEffectiveDueDate, syncAutoReminders } from './utils/reminders';
import { parseCsvToJobs } from './utils/csv';
import { createDefaultSettings } from './utils/seedData';
import { SignInScreen } from './components/SignInScreen';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { AddJobModal } from './components/AddJobModal';
import { OfflineIndicator } from './components/OfflineIndicator';

// Lazy-load secondary views so initial load stays fast and light
const BoardView = lazy(() =>
  import('./components/BoardView').then((m) => ({ default: m.BoardView }))
);
const JobsTableView = lazy(() =>
  import('./components/JobsTableView').then((m) => ({ default: m.JobsTableView }))
);
const CalendarView = lazy(() =>
  import('./components/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const RemindersView = lazy(() =>
  import('./components/RemindersView').then((m) => ({ default: m.RemindersView }))
);
const AiImportView = lazy(() =>
  import('./components/AiImportView').then((m) => ({ default: m.AiImportView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const JobDetailDrawer = lazy(() =>
  import('./components/JobDetailDrawer').then((m) => ({ default: m.JobDetailDrawer }))
);

const VIEW_TO_PATH: Record<ViewId, string> = {
  dashboard: '/',
  board: '/board',
  jobs: '/jobs',
  calendar: '/calendar',
  reminders: '/reminders',
  import: '/import',
  settings: '/settings',
};

function pathToView(pathname: string): ViewId {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const entry = (Object.entries(VIEW_TO_PATH) as Array<[ViewId, string]>).find(
    ([, p]) => p === clean
  );
  return entry ? entry[0] : 'dashboard';
}

function ViewSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading view">
      <div className="h-7 w-44 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-44 w-full rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
    </div>
  );
}

export default function App() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(() =>
    workspaceRepository.getSessionEmail()
  );
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [activeView, setActiveView] = useState<ViewId>(() => pathToView(window.location.pathname));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDefaultStatus, setAddDefaultStatus] = useState<JobStatus>('Applied');
  const [addPrefill, setAddPrefill] = useState<ParsedJobDraft | null>(null);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);

  const [saveRevision, setSaveRevision] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<WorkspaceData | null>(null);
  const workspaceRef = useRef<WorkspaceData | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), onUndo ? 6000 : 2800);
  }, []);

  const navigateTo = useCallback((view: ViewId) => {
    setActiveView(view);
    const nextPath = VIEW_TO_PATH[view];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ view }, '', nextPath);
    }
  }, []);

  // Sync view when user uses browser back/forward buttons
  useEffect(() => {
    const onPopState = () => {
      setActiveView(pathToView(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Flush any queued localStorage write immediately (tab close / sign out)
  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending) {
      pendingSaveRef.current = null;
      workspaceRepository
        .saveWorkspace(pending)
        .then(() => setSyncState('synced'))
        .catch(() => {
          if (!pendingSaveRef.current) pendingSaveRef.current = pending;
          setSyncState('error');
          showToast('Could not save changes — browser storage may be full. Export a JSON backup.');
        });
    }
  }, [showToast]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    window.addEventListener('beforeunload', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushPendingSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load workspace when signed-in email changes
  useEffect(() => {
    if (!sessionEmail) {
      setWorkspace(null);
      return;
    }
    let cancelled = false;
    workspaceRepository
      .loadWorkspace(sessionEmail)
      .then((loaded) => {
        if (!cancelled) {
          setWorkspace(loaded);
          setSyncState('synced');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSyncState('error');
          showToast('Could not load saved workspace data.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sessionEmail, showToast]);

  // Check AI backend availability once
  useEffect(() => {
    checkAiAvailability().then(setAiConfigured);
  }, []);

  // Apply Tailwind v4 class-based dark mode on <html>
  const darkMode = workspace?.settings.darkMode ?? false;
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Persist workspace optimistically with optional reminder reconciliation
  const commitWorkspace = useCallback(
    (
      updater: (prev: WorkspaceData) => WorkspaceData,
      options?: { skipReminderSync?: boolean }
    ) => {
      setWorkspace((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        return options?.skipReminderSync
          ? next
          : {
              ...next,
              reminders: syncAutoReminders(next.jobs, next.reminders, next.settings),
            };
      });
      setSaveRevision((n) => n + 1);
    },
    []
  );

  // Schedule debounced localStorage save outside React state updaters
  useEffect(() => {
    if (saveRevision === 0 || !workspace) return;
    pendingSaveRef.current = workspace;
    setSyncState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      flushPendingSave();
    }, 200);
  }, [saveRevision, workspace, flushPendingSave]);

  // Global keyboard shortcuts: "N" to add job, "/" to focus search
  useEffect(() => {
    if (!sessionEmail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setAddDefaultStatus('Applied');
        setAddPrefill(null);
        setAddModalOpen(true);
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionEmail]);

  const handleSignIn = (email: string) => {
    const clean = email.trim().toLowerCase();
    workspaceRepository.setSessionEmail(clean);
    setSessionEmail(clean);
    navigateTo('dashboard');
  };

  const handleSignOut = () => {
    flushPendingSave();
    workspaceRepository.setSessionEmail(null);
    setSessionEmail(null);
    setSelectedJobId(null);
    setSearchQuery('');
  };

  const createJobRecord = (payload: {
    company: string;
    role: string;
    jobLink?: string;
    appliedDate?: string;
    status?: JobStatus;
    deadlineDate?: string;
    notes?: string;
    location?: string;
    salary?: string;
    priority?: Priority;
    resumeVersion?: string;
    description?: string;
    skills?: string[];
  }): Job => {
    const nowIso = new Date().toISOString();
    const status = payload.status || 'Applied';
    return {
      id: makeId('job'),
      company: payload.company.trim(),
      role: payload.role.trim(),
      jobLink: payload.jobLink?.trim() || '',
      appliedDate: payload.appliedDate ?? (status === 'Wishlist' ? '' : todayStr()),
      status,
      deadlineDate: payload.deadlineDate || '',
      notes: payload.notes?.trim() || '',
      location: payload.location?.trim() || '',
      salary: payload.salary?.trim() || '',
      priority: payload.priority || 'Medium',
      resumeVersion:
        payload.resumeVersion?.trim() || workspace?.settings.defaultResumeVersion || '',
      description: payload.description?.trim() || '',
      skills: payload.skills || [],
      timeline: [{ id: makeId('tl'), from: null, to: status, at: nowIso }],
      createdAt: nowIso,
      updatedAt: nowIso,
      statusChangedAt: nowIso,
    };
  };

  const handleSaveNewJob = (payload: {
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
  }) => {
    const job = createJobRecord(payload);
    commitWorkspace((prev) => ({
      ...prev,
      jobs: [job, ...prev.jobs],
    }));
    setAddPrefill(null);
    showToast(`Added ${job.company} — ${job.role}`);
  };

  const handleQuickCreate = (company: string, role: string) => {
    const job = createJobRecord({ company, role, status: 'Applied', appliedDate: todayStr() });
    commitWorkspace((prev) => ({
      ...prev,
      jobs: [job, ...prev.jobs],
    }));
    showToast(`Added ${job.company} — ${job.role}`);
  };

  const handleMoveJob = (jobId: string, nextStatus: JobStatus) => {
    const prevJob = workspaceRef.current?.jobs.find((j) => j.id === jobId);
    if (!prevJob || prevJob.status === nextStatus) return;

    const snapshot = {
      status: prevJob.status,
      appliedDate: prevJob.appliedDate,
      updatedAt: prevJob.updatedAt,
      statusChangedAt: prevJob.statusChangedAt,
      timeline: prevJob.timeline,
    };

    const nowIso = new Date().toISOString();
    commitWorkspace((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => {
        if (j.id !== jobId || j.status === nextStatus) return j;
        return {
          ...j,
          status: nextStatus,
          appliedDate: !j.appliedDate && nextStatus !== 'Wishlist' ? todayStr() : j.appliedDate,
          updatedAt: nowIso,
          statusChangedAt: nowIso,
          timeline: [
            ...j.timeline,
            { id: makeId('tl'), from: j.status, to: nextStatus, at: nowIso },
          ],
        };
      }),
    }));

    showToast(`Moved to ${nextStatus}`, () => {
      commitWorkspace((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, ...snapshot } : j)),
      }));
      showToast(`Moved back to ${snapshot.status}`);
    });
  };

  const handleUpdateJob = (jobId: string, patch: Partial<Job>) => {
    const nowIso = new Date().toISOString();
    const affectsReminders =
      'appliedDate' in patch ||
      'deadlineDate' in patch ||
      'status' in patch ||
      'company' in patch ||
      'role' in patch;

    commitWorkspace(
      (prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, ...patch, updatedAt: nowIso } : j)),
      }),
      { skipReminderSync: !affectsReminders }
    );
  };

  const handleDeleteJob = (jobId: string) => {
    const current = workspaceRef.current;
    const prevIndex = current ? current.jobs.findIndex((j) => j.id === jobId) : -1;
    const prevJob = prevIndex >= 0 && current ? current.jobs[prevIndex] : null;
    const prevReminders = current ? current.reminders.filter((r) => r.jobId === jobId) : [];

    commitWorkspace((prev) => ({
      ...prev,
      jobs: prev.jobs.filter((j) => j.id !== jobId),
      reminders: prev.reminders.filter((r) => r.jobId !== jobId),
    }));
    setSelectedJobId((cur) => (cur === jobId ? null : cur));

    if (prevJob) {
      showToast(`Deleted ${prevJob.company}`, () => {
        commitWorkspace((prev) => {
          if (prev.jobs.some((j) => j.id === prevJob.id)) return prev;
          const nextJobs = [...prev.jobs];
          const insertAt = Math.min(Math.max(0, prevIndex), nextJobs.length);
          nextJobs.splice(insertAt, 0, prevJob);
          const existingRemIds = new Set(prev.reminders.map((r) => r.id));
          const restoredReminders = prevReminders.filter((r) => !existingRemIds.has(r.id));
          return {
            ...prev,
            jobs: nextJobs,
            reminders: [...prev.reminders, ...restoredReminders],
          };
        });
        showToast(`Restored ${prevJob.company}`);
      });
    } else {
      showToast('Deleted application');
    }
  };

  const handleMarkReminderDone = (id: string) => {
    commitWorkspace(
      (prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: true } : r)),
      }),
      { skipReminderSync: true }
    );
    showToast('Reminder marked done');
  };

  const handleReopenReminder = (id: string) => {
    commitWorkspace(
      (prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: false } : r)),
      }),
      { skipReminderSync: true }
    );
  };

  const handleSnoozeReminder = (id: string, days: number) => {
    const snoozedUntil = addDaysStr(todayStr(), days);
    commitWorkspace(
      (prev) => ({
        ...prev,
        reminders: prev.reminders.map((r: Reminder) =>
          r.id === id ? { ...r, snoozedUntil, done: false } : r
        ),
      }),
      { skipReminderSync: true }
    );
    showToast(`Snoozed ${days === 1 ? '1 day' : `${days} days`}`);
  };

  const handleUpdateSettings = (patch: Partial<UserSettings>) => {
    const affectsReminders = 'followUpDays' in patch || 'staleDays' in patch;
    commitWorkspace(
      (prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }),
      { skipReminderSync: !affectsReminders }
    );
  };

  const handleRenameResumeVersion = (oldName: string, newName: string) => {
    const prevKey = oldName.trim().toLowerCase();
    const nextTrimmed = newName.trim();
    if (!prevKey || !nextTrimmed || prevKey === nextTrimmed.toLowerCase()) return;
    commitWorkspace(
      (prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) =>
          (j.resumeVersion || '').trim().toLowerCase() === prevKey
            ? { ...j, resumeVersion: nextTrimmed }
            : j
        ),
      }),
      { skipReminderSync: true }
    );
  };

  const handleClearSampleData = () => {
    commitWorkspace((prev) => ({
      ...prev,
      jobs: prev.jobs.filter((j) => !j.isSample),
    }));
    showToast('Sample data cleared');
  };

  const handleResetWorkspace = () => {
    if (!workspace) return;
    commitWorkspace((prev) => ({
      ...prev,
      jobs: [],
      reminders: [],
      settings: prev.settings || createDefaultSettings(prev.email),
    }));
    showToast('Workspace cleared');
  };

  const handleBulkAddJobs = (drafts: ParsedJobDraft[]) => {
    const newJobs = drafts.map((d) =>
      createJobRecord({
        company: d.company || 'Untitled Company',
        role: d.role || 'Untitled Role',
        location: d.location,
        deadlineDate: d.deadlineDate,
        appliedDate: d.appliedDate,
        salary: d.salary,
        jobLink: d.jobLink,
        skills: d.skills,
        status: d.status,
        notes: d.notes,
        description: d.rawText,
      })
    );
    commitWorkspace((prev) => ({
      ...prev,
      jobs: [...newJobs, ...prev.jobs],
    }));
    showToast(`Imported ${newJobs.length} job${newJobs.length === 1 ? '' : 's'}`);
    navigateTo('jobs');
  };

  const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB safety guard

  const handleImportCsvFile = (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) {
      showToast('CSV file is too large (max 5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Could not read the selected CSV file.');
    };
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { jobs: parsed, error } = parseCsvToJobs(text);
      if (error) {
        showToast(error);
        return;
      }
      if (parsed.length === 0) {
        showToast('No valid job rows found in CSV.');
        return;
      }
      const current = workspaceRef.current;
      const existingKeys = new Set(
        (current?.jobs || []).map(
          (j) => `${j.company.trim().toLowerCase()}::${j.role.trim().toLowerCase()}`
        )
      );
      const fresh = parsed.filter(
        (j) =>
          !existingKeys.has(`${j.company.trim().toLowerCase()}::${j.role.trim().toLowerCase()}`)
      );
      if (fresh.length === 0) {
        showToast('All CSV rows are already in your tracker.');
        return;
      }
      commitWorkspace((prev) => ({
        ...prev,
        jobs: [...fresh, ...prev.jobs],
      }));
      showToast(`Imported ${fresh.length} job${fresh.length === 1 ? '' : 's'} from CSV`);
    };
    reader.readAsText(file);
  };

  const handleExportBackup = () => {
    if (!workspace) return;
    exportWorkspaceBackup(workspace);
    showToast('Backup downloaded');
  };

  const handleRestoreBackupFile = (file: File) => {
    if (!workspace) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showToast('Backup file is too large (max 5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Could not read the selected backup file.');
    };
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { data, error } = parseWorkspaceBackup(workspace.email, text);
      if (error || !data) {
        showToast(error || 'Invalid backup file.');
        return;
      }
      commitWorkspace(() => data, { skipReminderSync: true });
      showToast(`Restored ${data.jobs.length} jobs from backup`);
    };
    reader.readAsText(file);
  };

  const reminderAlertCount = useMemo(() => {
    if (!workspace) return 0;
    const today = todayStr();
    const jobIds = new Set(workspace.jobs.map((j) => j.id));
    return workspace.reminders.filter((r) => {
      if (r.done || !jobIds.has(r.jobId)) return false;
      return daysBetween(today, getEffectiveDueDate(r)) <= 0;
    }).length;
  }, [workspace]);

  const selectedJob = useMemo(
    () => workspace?.jobs.find((j) => j.id === selectedJobId) || null,
    [workspace, selectedJobId]
  );

  if (!sessionEmail) {
    return <SignInScreen onSignIn={handleSignIn} />;
  }

  if (!workspace) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500 dark:text-slate-400">
        Opening workspace...
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeView={activeView}
        onSelectView={navigateTo}
        email={workspace.email}
        syncState={syncState}
        onSignOut={handleSignOut}
        onOpenAddModal={() => {
          setAddDefaultStatus('Applied');
          setAddPrefill(null);
          setAddModalOpen(true);
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        darkMode={workspace.settings.darkMode}
        onToggleDarkMode={() => handleUpdateSettings({ darkMode: !workspace.settings.darkMode })}
        reminderAlertCount={reminderAlertCount}
      >
        {activeView === 'dashboard' && (
          <DashboardView
            jobs={workspace.jobs}
            reminders={workspace.reminders}
            settings={workspace.settings}
            onQuickCreate={handleQuickCreate}
            onOpenAddModal={() => {
              setAddDefaultStatus('Applied');
              setAddPrefill(null);
              setAddModalOpen(true);
            }}
            onSelectJob={setSelectedJobId}
            onNavigate={navigateTo}
            onMarkReminderDone={handleMarkReminderDone}
            onSnoozeReminder={handleSnoozeReminder}
            onClearSampleData={handleClearSampleData}
          />
        )}

        <Suspense fallback={<ViewSkeleton />}>
          {activeView === 'board' && (
            <BoardView
              jobs={workspace.jobs}
              searchQuery={searchQuery}
              settings={workspace.settings}
              onMoveJob={handleMoveJob}
              onSelectJob={setSelectedJobId}
              onOpenAddModal={(status = 'Wishlist') => {
                setAddDefaultStatus(status);
                setAddPrefill(null);
                setAddModalOpen(true);
              }}
            />
          )}

          {activeView === 'jobs' && (
            <JobsTableView
              jobs={workspace.jobs}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              settings={workspace.settings}
              onSelectJob={setSelectedJobId}
              onMoveJob={handleMoveJob}
              onQuickCreate={handleQuickCreate}
              onOpenAddModal={() => {
                setAddDefaultStatus('Applied');
                setAddPrefill(null);
                setAddModalOpen(true);
              }}
              onImportCsvFile={handleImportCsvFile}
            />
          )}

          {activeView === 'calendar' && (
            <CalendarView
              jobs={workspace.jobs}
              reminders={workspace.reminders}
              onSelectJob={setSelectedJobId}
              onOpenAddModal={() => {
                setAddDefaultStatus('Wishlist');
                setAddPrefill(null);
                setAddModalOpen(true);
              }}
            />
          )}

          {activeView === 'reminders' && (
            <RemindersView
              jobs={workspace.jobs}
              reminders={workspace.reminders}
              onMarkDone={handleMarkReminderDone}
              onReopen={handleReopenReminder}
              onSnooze={handleSnoozeReminder}
              onSelectJob={setSelectedJobId}
            />
          )}

          {activeView === 'import' && (
            <AiImportView
              jobs={workspace.jobs}
              onPrefillAddJob={(draft) => {
                setAddPrefill(draft);
                setAddDefaultStatus(draft.status);
                setAddModalOpen(true);
              }}
              onBulkAddJobs={handleBulkAddJobs}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              email={workspace.email}
              jobs={workspace.jobs}
              settings={workspace.settings}
              aiConfigured={aiConfigured}
              onUpdateSettings={handleUpdateSettings}
              onRenameResumeVersion={handleRenameResumeVersion}
              onClearSampleData={handleClearSampleData}
              onResetWorkspace={handleResetWorkspace}
              onImportCsvFile={handleImportCsvFile}
              onRestoreBackupFile={handleRestoreBackupFile}
              onExportBackup={handleExportBackup}
              onSignOut={handleSignOut}
            />
          )}
        </Suspense>
      </AppShell>

      <AddJobModal
        open={addModalOpen}
        defaultStatus={addDefaultStatus}
        prefill={addPrefill}
        defaultResumeVersion={workspace.settings.defaultResumeVersion}
        resumeVersions={workspace.settings.resumeVersions}
        onClose={() => {
          setAddModalOpen(false);
          setAddPrefill(null);
        }}
        onSave={handleSaveNewJob}
      />

      {selectedJob && (
        <Suspense fallback={null}>
          <JobDetailDrawer
            job={selectedJob}
            settings={workspace.settings}
            onClose={() => setSelectedJobId(null)}
            onUpdateJob={handleUpdateJob}
            onMoveJob={handleMoveJob}
            onDeleteJob={handleDeleteJob}
          />
        </Suspense>
      )}

      <OfflineIndicator />

      {/* Transient Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900 lg:bottom-6 max-w-[calc(100vw-2rem)]"
        >
          <span className="truncate">{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                const undo = toast.onUndo;
                if (toastTimerRef.current) {
                  window.clearTimeout(toastTimerRef.current);
                  toastTimerRef.current = null;
                }
                setToast(null);
                undo?.();
              }}
              className="shrink-0 font-semibold text-blue-300 hover:text-blue-200 underline underline-offset-2 dark:text-blue-700 dark:hover:text-blue-800 cursor-pointer"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </>
  );
}
