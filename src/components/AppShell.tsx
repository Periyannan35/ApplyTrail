import React from 'react';
import {
  LayoutDashboard,
  Kanban,
  List,
  Calendar,
  Bell,
  Sparkles,
  Settings,
  Plus,
  Search,
  Moon,
  Sun,
  LogOut,
  Briefcase,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import { SyncState, ViewId } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  email: string;
  syncState: SyncState;
  onSignOut: () => void;
  onOpenAddModal: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  reminderAlertCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  mobilePrimary?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, mobilePrimary: true },
  { id: 'board', label: 'Board', shortLabel: 'Board', icon: Kanban, mobilePrimary: true },
  { id: 'jobs', label: 'Jobs', shortLabel: 'Jobs', icon: List, mobilePrimary: true },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Cal', icon: Calendar, mobilePrimary: true },
  { id: 'reminders', label: 'Reminders', shortLabel: 'Alerts', icon: Bell, mobilePrimary: true },
  { id: 'import', label: 'AI Import', shortLabel: 'Import', icon: Sparkles, mobilePrimary: true },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const VIEW_TITLES: Record<ViewId, string> = {
  dashboard: 'Dashboard',
  board: 'Pipeline Board',
  jobs: 'All Applications',
  calendar: 'Calendar',
  reminders: 'Reminders',
  import: 'AI Import',
  settings: 'Settings',
};

export function AppShell({
  activeView,
  onSelectView,
  email,
  syncState,
  onSignOut,
  onOpenAddModal,
  searchQuery,
  onSearchChange,
  searchInputRef,
  darkMode,
  onToggleDarkMode,
  reminderAlertCount,
  children,
}: AppShellProps) {
  const mobileNav = NAV_ITEMS.filter((i) => i.mobilePrimary);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sticky top-0 h-screen">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
            <Briefcase className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            ApplyTrail
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5 thin-scroll" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'reminders' && reminderAlertCount > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {reminderAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account & Sync Footer */}
        <div className="border-t border-slate-100 p-4 dark:border-slate-800/80 space-y-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100" title={email}>
              {email}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {syncState === 'saving' ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>Saving...</span>
                </>
              ) : syncState === 'error' ? (
                <span className="text-red-600 dark:text-red-400">Save error</span>
              ) : (
                <>
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Synced</span>
                </>
              )}
            </div>
          </div>

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 bg-white/95 px-3 sm:px-6 lg:px-8 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectView('dashboard')}
              className="flex lg:hidden h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0 cursor-pointer"
              aria-label="Go to Dashboard"
            >
              <Briefcase className="h-4 w-4" />
            </button>
            <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          {/* Search Input */}
          <div className="hidden md:flex flex-1 max-w-md items-center">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (activeView !== 'jobs' && activeView !== 'board' && e.target.value.trim()) {
                    onSelectView('jobs');
                  }
                }}
                placeholder="Search company, role, or skill..."
                aria-label="Search applications"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectView('reminders')}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              aria-label={`Reminders (${reminderAlertCount} due)`}
              title="Reminders"
            >
              <Bell className="h-4 w-4" />
              {reminderAlertCount > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {reminderAlertCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 cursor-pointer whitespace-nowrap shrink-0"
              title="Add Job (Shortcut: N)"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Job</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        </header>

        {/* Scrollable View Body */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 flex lg:hidden items-center justify-around border-t border-slate-200 bg-white/95 px-1 py-1 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95"
        aria-label="Mobile navigation"
      >
        {mobileNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.id === 'reminders' && reminderAlertCount > 0 && (
                  <span className="absolute -right-2 -top-1 rounded-full bg-red-600 px-1 text-[9px] font-bold leading-tight text-white tabular-nums">
                    {reminderAlertCount > 9 ? '9+' : reminderAlertCount}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
