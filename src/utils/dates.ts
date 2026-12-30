export function toDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseLocalDate(dateStr: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

export function isValidDateStr(dateStr: string): boolean {
  return parseLocalDate(dateStr) !== null;
}

export function isoToLocalDateStr(isoStr: string): string {
  if (!isoStr) return '';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return '';
  return toDateStr(parsed);
}

export function addDaysStr(dateStr: string, days: number): string {
  const base = parseLocalDate(dateStr) ?? new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return toDateStr(next);
}

export function daysBetween(fromStr: string, toStr: string): number {
  const a = parseLocalDate(fromStr);
  const b = parseLocalDate(toStr);
  if (!a || !b) return 0;
  const diffMs = b.getTime() - a.getTime();
  return Math.round(diffMs / 86_400_000);
}

export function daysSinceIso(isoStr: string): number {
  if (!isoStr) return 0;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 0;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const thatMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((todayMidnight - thatMidnight) / 86_400_000);
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateWithYear(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelativeDate(dateStr: string): string {
  if (!dateStr) return '—';
  const diff = daysBetween(todayStr(), dateStr);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff <= 14) return `In ${diff} days`;
  if (diff < -1 && diff >= -14) return `${Math.abs(diff)}d ago`;
  return formatShortDate(dateStr);
}

export function formatIsoTime(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function isOverdueDate(dateStr: string): boolean {
  if (!dateStr) return false;
  return daysBetween(todayStr(), dateStr) < 0;
}

export function isTodayDate(dateStr: string): boolean {
  return dateStr === todayStr();
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getLast7Days(): Array<{ dateStr: string; label: string }> {
  const today = new Date();
  const result: Array<{ dateStr: string; label: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    result.push({
      dateStr: toDateStr(d),
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
    });
  }
  return result;
}
