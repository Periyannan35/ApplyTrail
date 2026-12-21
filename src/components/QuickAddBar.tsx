import React, { useState } from 'react';
import { CornerDownLeft, Plus } from 'lucide-react';

interface QuickAddBarProps {
  onQuickCreate: (company: string, role: string) => void;
  placeholder?: string;
}

export function QuickAddBar({
  onQuickCreate,
  placeholder = 'Quick add: type "Stripe - Software Engineer Intern" and press Enter',
}: QuickAddBarProps) {
  const [value, setValue] = useState('');
  const [hint, setHint] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = value.trim();
    if (!raw) return;

    let company = '';
    let role = '';

    const splitDash = raw.split(/\s+[-–—|@]\s+/);
    if (splitDash.length >= 2) {
      company = splitDash[0].trim();
      role = splitDash.slice(1).join(' - ').trim();
    } else if (/\s+at\s+/i.test(raw)) {
      const idx = raw.search(/\s+at\s+/i);
      role = raw.slice(0, idx).trim();
      company = raw.slice(idx + 4).trim();
    } else {
      company = raw;
      role = 'Software Engineer Intern';
    }

    if (!company) {
      setHint('Enter at least a company name.');
      return;
    }

    onQuickCreate(company, role || 'New Role');
    setValue('');
    setHint('');
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15 dark:border-slate-800 dark:bg-slate-900 dark:focus-within:border-blue-500">
        <Plus className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (hint) setHint('');
          }}
          placeholder={placeholder}
          aria-label="Quick add job"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-blue-600 hover:text-white disabled:opacity-40 disabled:hover:bg-slate-100 disabled:hover:text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-600 dark:hover:text-white cursor-pointer disabled:cursor-default whitespace-nowrap"
        >
          <span>Add</span>
          <CornerDownLeft className="h-3 w-3" />
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{hint}</p>}
    </form>
  );
}
