import { JOB_STATUSES, Job, JobStatus, PRIORITIES, Priority } from '../types';
import { isValidDateStr, makeId, todayStr } from './dates';
import { escapeSafeCsvCell, safeExternalUrl } from './security';

const CSV_HEADERS = [
  'Company',
  'Role',
  'Status',
  'Priority',
  'Applied Date',
  'Deadline Date',
  'Location',
  'Salary',
  'Resume Version',
  'Job Link',
  'Skills',
  'Notes',
  'Description',
];

export function exportJobsToCsv(jobs: Job[]): void {
  const rows = [
    CSV_HEADERS.join(','),
    ...jobs.map((j) =>
      [
        j.company,
        j.role,
        j.status,
        j.priority,
        j.appliedDate,
        j.deadlineDate,
        j.location,
        j.salary,
        j.resumeVersion,
        j.jobLink,
        j.skills.join('; '),
        j.notes,
        j.description,
      ]
        .map((c) => escapeSafeCsvCell(String(c ?? '')))
        .join(',')
    ),
  ];

  const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `applytrail-jobs-${todayStr()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function parseCsvToJobs(csvText: string): {
  jobs: Job[];
  skipped: number;
  error?: string;
} {
  const rows = parseCsvRows(csvText.replace(/^\uFEFF/, ''));
  if (rows.length === 0) {
    return { jobs: [], skipped: 0, error: 'The selected CSV file is empty.' };
  }
  if (rows.length < 2) {
    return {
      jobs: [],
      skipped: 0,
      error: 'Include a header row (Company, Role, ...) and at least one job row.',
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIndex = (aliases: string[], exclude: string[] = []): number => {
    const exact = headers.findIndex((h) => aliases.includes(h));
    if (exact !== -1) return exact;
    return headers.findIndex(
      (h) => !exclude.some((ex) => h.includes(ex)) && aliases.some((a) => h.includes(a))
    );
  };

  const idxCompany = colIndex(['company', 'employer', 'organization']);
  const idxRole = colIndex(['role', 'position', 'title', 'job'], ['link', 'url', 'id']);
  if (idxCompany === -1 && idxRole === -1) {
    return {
      jobs: [],
      skipped: 0,
      error: 'Could not find a "Company" or "Role" column in the CSV header.',
    };
  }

  const idxStatus = colIndex(['status', 'stage']);
  const idxPriority = colIndex(['priority']);
  const idxApplied = colIndex(['applied']);
  const idxDeadline = colIndex(['deadline', 'due', 'interview', 'oa']);
  const idxLocation = colIndex(['location', 'city']);
  const idxSalary = colIndex(['salary', 'stipend', 'comp', 'pay']);
  const idxResume = colIndex(['resume']);
  const idxLink = colIndex(['link', 'url']);
  const idxSkills = colIndex(['skill']);
  const idxNotes = colIndex(['note']);
  const idxDesc = colIndex(['description', 'jd']);

  const jobs: Job[] = [];
  let skipped = 0;
  const nowIso = new Date().toISOString();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (idx: number) => (idx >= 0 && r[idx] ? r[idx].trim() : '');
    const company = get(idxCompany);
    const role = get(idxRole);
    if (!company && !role) {
      skipped++;
      continue;
    }

    const rawStatus = get(idxStatus);
    const matchedStatus =
      JOB_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      (/oa|assess/i.test(rawStatus) ? 'OA / Assessment' : 'Applied');

    const rawPriority = get(idxPriority);
    const matchedPriority: Priority =
      PRIORITIES.find((p) => p.toLowerCase() === rawPriority.toLowerCase()) || 'Medium';

    const skillsRaw = get(idxSkills);
    const skills = skillsRaw
      ? skillsRaw
          .split(/[;|,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 16)
      : [];

    const appliedDate = isValidDateStr(get(idxApplied)) ? get(idxApplied) : todayStr();
    const deadlineDate = isValidDateStr(get(idxDeadline)) ? get(idxDeadline) : '';
    const safeLink = safeExternalUrl(get(idxLink)) || '';

    jobs.push({
      id: makeId('job'),
      company: company || 'Untitled Company',
      role: role || 'Untitled Role',
      status: matchedStatus as JobStatus,
      priority: matchedPriority,
      appliedDate: matchedStatus === 'Wishlist' ? '' : appliedDate,
      deadlineDate,
      location: get(idxLocation),
      salary: get(idxSalary),
      resumeVersion: get(idxResume),
      jobLink: safeLink,
      skills,
      notes: get(idxNotes),
      description: get(idxDesc),
      timeline: [
        {
          id: makeId('tl'),
          from: null,
          to: matchedStatus as JobStatus,
          at: nowIso,
          note: 'Imported from CSV',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
      statusChangedAt: nowIso,
    });
  }

  return { jobs, skipped };
}
