import test from 'node:test';
import assert from 'node:assert/strict';

import { escapeSafeCsvCell, isValidEmail, safeExternalUrl } from '../src/utils/security.ts';
import { addDaysStr, daysBetween, isValidDateStr, parseLocalDate, todayStr } from '../src/utils/dates.ts';
import { parseCsvToJobs } from '../src/utils/csv.ts';
import { hydrateWorkspace, parseWorkspaceBackup } from '../src/services/storage.ts';
import {
  computeResumeMatchLocal,
  parseEmailsBulkLocal,
  parseJobTextLocal,
} from '../src/utils/localAi.ts';
import { isJobStale, syncAutoReminders } from '../src/utils/reminders.ts';
import { computeResumeStats, getResumeProfileForJob } from '../src/utils/resumes.ts';
import { createDefaultSettings } from '../src/utils/seedData.ts';
import { parseJobWithAi } from '../src/services/aiService.ts';
import type { Job, Reminder } from '../src/types.ts';

test('security: safeExternalUrl allows only http(s) within length cap', () => {
  assert.equal(safeExternalUrl('https://stripe.com/jobs'), 'https://stripe.com/jobs');
  assert.equal(safeExternalUrl('http://example.com/role'), 'http://example.com/role');
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeExternalUrl('vbscript:msgbox(1)'), null);
  assert.equal(safeExternalUrl('not-a-url'), null);
  assert.equal(safeExternalUrl('https://example.com/' + 'a'.repeat(2100)), null);
});

test('security: escapeSafeCsvCell neutralizes formula prefixes including leading whitespace', () => {
  assert.equal(escapeSafeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeSafeCsvCell('  +cmd|calc'), "'  +cmd|calc");
  assert.equal(escapeSafeCsvCell('@importxml'), "'@importxml");
  assert.equal(escapeSafeCsvCell('Stripe, Inc.'), '"Stripe, Inc."');
  assert.equal(escapeSafeCsvCell('Senior "SWE"'), '"Senior ""SWE"""');
  assert.equal(escapeSafeCsvCell('Normal role'), 'Normal role');
});

test('security: isValidEmail validates basic email format', () => {
  assert.equal(isValidEmail('student@university.edu'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail('a@b'), false);
  assert.equal(isValidEmail(''), false);
});

test('dates: parseLocalDate rejects impossible calendar dates and handles leap years', () => {
  assert.equal(isValidDateStr('2026-02-31'), false);
  assert.equal(isValidDateStr('2025-02-29'), false);
  assert.equal(isValidDateStr('2024-02-29'), true);
  assert.equal(isValidDateStr('2026-13-01'), false);
  assert.equal(parseLocalDate('2026-02-31'), null);
  assert.equal(daysBetween('2026-05-01', '2026-05-08'), 7);
  assert.equal(addDaysStr('2026-05-01', 7), '2026-05-08');
});

test('csv: avoids matching Job Link as Role and sanitizes unsafe URLs and dates', () => {
  const csv = [
    'Company,Job Link,Applied,Deadline,Status',
    'Stripe,javascript:alert(1),2026-02-31,2026-06-10,Applied',
    'Vercel,https://vercel.com/careers,2026-05-01,2026-05-15,OA',
  ].join('\n');
  const { jobs, error } = parseCsvToJobs(csv);
  assert.equal(error, undefined);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].company, 'Stripe');
  assert.equal(jobs[0].role, 'Untitled Role');
  assert.equal(jobs[0].jobLink, '');
  assert.equal(jobs[0].appliedDate, todayStr());
  assert.equal(jobs[1].jobLink, 'https://vercel.com/careers');
  assert.equal(jobs[1].status, 'OA / Assessment');
});

test('storage: parseWorkspaceBackup rejects bad JSON and sanitizes hostile records', () => {
  assert.equal(parseWorkspaceBackup('a@b.com', '{not json').data, null);
  assert.equal(parseWorkspaceBackup('a@b.com', '{"foo":1}').data, null);

  const backup = JSON.stringify({
    workspace: {
      jobs: [
        {
          id: 'j1',
          company: 'Acme',
          role: 'SWE',
          status: 'BOGUS_STATUS',
          priority: 'URGENT',
          jobLink: 'javascript:alert(1)',
          deadlineDate: '2026-02-31',
          skills: ['React', 42, null, 'TypeScript'],
        },
        { company: '', role: '' },
      ],
      reminders: [
        { id: 'r1', jobId: 'j1', title: 'Call recruiter', dueDate: '2026-02-31', type: 'invalid' },
        { id: 'r2', jobId: '', title: 'Orphan' },
      ],
      settings: {
        resumeSummary: 'Legacy TypeScript React Python summary',
        followUpDays: 999,
        staleDays: -5,
        resumeVersions: [],
      },
    },
  });

  const { data, error } = parseWorkspaceBackup('User@Test.com', backup);
  assert.equal(error, undefined);
  assert.ok(data);
  assert.equal(data.email, 'user@test.com');
  assert.equal(data.jobs.length, 1);
  assert.equal(data.jobs[0].status, 'Applied');
  assert.equal(data.jobs[0].priority, 'Medium');
  assert.equal(data.jobs[0].jobLink, '');
  assert.equal(data.jobs[0].deadlineDate, '');
  assert.deepEqual(data.jobs[0].skills, ['React', 'TypeScript']);
  assert.equal(data.jobs[0].timeline.length, 1);
  assert.equal(data.settings.followUpDays, 60);
  assert.equal(data.settings.staleDays, 3);
  assert.equal(data.settings.resumeVersions.length, 1);
  assert.equal(data.settings.resumeVersions[0].skillsSummary, 'Legacy TypeScript React Python summary');
});

test('storage: hydrateWorkspace migrates cleanly without crashing on null fields', () => {
  const hydrated = hydrateWorkspace('me@uni.edu', { jobs: undefined, reminders: undefined });
  assert.equal(hydrated.email, 'me@uni.edu');
  assert.deepEqual(hydrated.jobs, []);
  assert.ok(hydrated.settings.resumeVersions.length >= 1);
});

test('localAi: extracts ATS display name, status precedence, currencies, and bulk emails', () => {
  const rejection = parseJobTextLocal(
    `From: "Stripe Recruiting" <noreply@greenhouse.io>\nSubject: Update on your Software Engineer Intern interview\n\nHi there,\nUnfortunately we will not be moving forward with your interview process at this time.\nThe Stripe Recruiting Team`
  );
  assert.equal(rejection.company, 'Stripe');
  assert.equal(rejection.status, 'Rejected');

  const oa = parseJobTextLocal(
    `From: hiring@shopify.com\nSubject: Online Assessment — Backend Engineer Intern at Shopify\nLocation: Toronto, ON\nSalary: CA$48 / hr\nPlease complete your HackerRank assessment by 2026-06-20. Skills: Go, GraphQL, Docker.`
  );
  assert.equal(oa.company, 'Shopify');
  assert.equal(oa.status, 'OA / Assessment');
  assert.equal(oa.deadlineDate, '2026-06-20');
  assert.match(oa.salary, /CA\$48/);
  assert.ok(oa.skills.includes('GraphQL'));

  const bulk = parseEmailsBulkLocal(
    `From: hiring@a.com\nSubject: Thank you for applying — SWE Intern at Alpha\nWe received your application.\n---\nFrom: talent@b.io\nSubject: Interview Invitation — Frontend Intern at Beta\nWe would love to schedule a technical interview.`
  );
  assert.equal(bulk.length, 2);
  assert.equal(bulk[0].status, 'Applied');
  assert.equal(bulk[1].status, 'Interview');
});

test('reminders: auto-creates follow-up, deadline, and stale reminders while preserving state', () => {
  const today = todayStr();
  const oldApplied = addDaysStr(today, -16);
  const oldIso = new Date(Date.now() - 16 * 86_400_000).toISOString();
  const job: Job = {
    id: 'job_1',
    company: 'Datadog',
    role: 'SWE Intern',
    jobLink: '',
    appliedDate: oldApplied,
    status: 'Applied',
    deadlineDate: addDaysStr(today, 3),
    notes: '',
    location: 'NYC',
    salary: '',
    resumeVersion: 'SWE_Resume_v3.pdf',
    priority: 'High',
    description: '',
    skills: ['Go'],
    timeline: [{ id: 't1', from: null, to: 'Applied', at: oldIso }],
    createdAt: oldIso,
    updatedAt: oldIso,
    statusChangedAt: oldIso,
  };

  const first = syncAutoReminders([job], [], { followUpDays: 7, staleDays: 14 });
  assert.equal(first.filter((r) => r.type === 'followup').length, 1);
  assert.equal(first.filter((r) => r.type === 'deadline').length, 1);
  assert.equal(first.filter((r) => r.type === 'stale').length, 1);

  const followUp = first.find((r) => r.type === 'followup')!;
  const updated: Reminder[] = first.map((r) =>
    r.id === followUp.id ? { ...r, done: true, snoozedUntil: addDaysStr(today, 5) } : r
  );
  const second = syncAutoReminders([job], updated, { followUpDays: 7, staleDays: 14 });
  const followUpAfter = second.find((r) => r.type === 'followup')!;
  assert.equal(followUpAfter.done, true);
  assert.equal(followUpAfter.snoozedUntil, addDaysStr(today, 5));

  const afterReject = syncAutoReminders([{ ...job, status: 'Rejected' }], second, {
    followUpDays: 7,
    staleDays: 14,
  });
  assert.equal(afterReject.length, 0);
});

test('resumes: matches each job against its assigned resume version and tracks response rates', () => {
  const settings = createDefaultSettings('student@uni.edu');
  const feProfile = getResumeProfileForJob({ resumeVersion: 'Frontend_Resume_v2.pdf' }, settings);
  assert.equal(feProfile.name, 'Frontend_Resume_v2.pdf');
  const match = computeResumeMatchLocal(feProfile.skillsSummary, {
    role: 'Frontend Intern',
    description: 'React TypeScript Tailwind CSS Playwright',
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'Playwright'],
  });
  assert.equal(match.score, 100);

  const nowIso = new Date().toISOString();
  const base: Omit<Job, 'id' | 'status' | 'resumeVersion'> = {
    company: 'Co',
    role: 'SWE',
    jobLink: '',
    appliedDate: todayStr(),
    deadlineDate: '',
    notes: '',
    location: '',
    salary: '',
    priority: 'Medium',
    description: '',
    skills: [],
    timeline: [{ id: 't', from: null, to: 'Applied', at: nowIso }],
    createdAt: nowIso,
    updatedAt: nowIso,
    statusChangedAt: nowIso,
  };
  const stats = computeResumeStats(
    [
      { ...base, id: '1', status: 'Interview', resumeVersion: 'Frontend_Resume_v2.pdf' },
      { ...base, id: '2', status: 'Applied', resumeVersion: 'Frontend_Resume_v2.pdf' },
      { ...base, id: '3', status: 'Offer', resumeVersion: 'SWE_Resume_v3.pdf' },
    ],
    settings.resumeVersions
  );
  const feStats = stats.find((s) => s.version.name === 'Frontend_Resume_v2.pdf')!;
  assert.equal(feStats.totalJobs, 2);
  assert.equal(feStats.submitted, 2);
  assert.equal(feStats.interviews, 1);
  assert.equal(feStats.responseRate, 50);
  const sweStats = stats.find((s) => s.version.name === 'SWE_Resume_v3.pdf')!;
  assert.equal(sweStats.offers, 1);
  assert.equal(sweStats.responseRate, 100);
});

test('localAi: flips DD/MM/YYYY dates, rejects impossible dates, and trims bracketed URLs', () => {
  const slashDate = parseJobTextLocal(
    'Backend Intern at Acme\nPlease apply by due 20/05/2026 at [https://acme.example/jobs] or {https://vercel.com/careers}.'
  );
  assert.equal(slashDate.deadlineDate, '2026-05-20');
  assert.equal(slashDate.jobLink, 'https://acme.example/jobs');

  const trailingBrace = parseJobTextLocal('Role at Beta {https://beta.example/careers}');
  assert.equal(trailingBrace.jobLink, 'https://beta.example/careers');

  const impossible = parseJobTextLocal(
    'SWE Intern at Gamma\nDeadline: February 31, 2026\nBackup date: 2026-02-31'
  );
  assert.equal(impossible.deadlineDate, '');
});

test('reminders: excludes Wishlist from stale alerts and prunes orphaned custom reminders', () => {
  const today = todayStr();
  const oldIso = new Date(Date.now() - 20 * 86_400_000).toISOString();
  const baseJob: Job = {
    id: 'job_w1',
    company: 'Notion',
    role: 'Product Engineer',
    jobLink: '',
    appliedDate: '',
    status: 'Wishlist',
    deadlineDate: '',
    notes: '',
    location: 'SF',
    salary: '',
    resumeVersion: '',
    priority: 'Medium',
    description: '',
    skills: [],
    timeline: [{ id: 't1', from: null, to: 'Wishlist', at: oldIso }],
    createdAt: oldIso,
    updatedAt: oldIso,
    statusChangedAt: oldIso,
  };

  assert.equal(isJobStale(baseJob, 14), false);

  const orphanReminder: Reminder = {
    id: 'rem_orphan',
    jobId: 'deleted_job',
    type: 'custom',
    title: 'Old note',
    detail: 'Should be pruned',
    dueDate: today,
    done: false,
    createdAt: oldIso,
  };
  const validCustom: Reminder = {
    id: 'rem_valid',
    jobId: baseJob.id,
    type: 'custom',
    title: 'Prep portfolio',
    detail: 'Keep this',
    dueDate: today,
    done: false,
    createdAt: oldIso,
  };

  const synced = syncAutoReminders([baseJob], [orphanReminder, validCustom], {
    followUpDays: 7,
    staleDays: 14,
  });
  assert.equal(synced.some((r) => r.type === 'stale'), false);
  assert.equal(synced.some((r) => r.id === 'rem_orphan'), false);
  assert.equal(synced.some((r) => r.id === 'rem_valid'), true);

  const appliedOld: Job = {
    ...baseJob,
    id: 'job_a1',
    status: 'Applied',
    appliedDate: addDaysStr(today, -20),
    timeline: [{ id: 't2', from: null, to: 'Applied', at: oldIso }],
  };
  assert.equal(isJobStale(appliedOld, 14), true);
});

test('aiService: short-circuits offline without calling fetch', async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { onLine: false },
  });
  globalThis.fetch = (async () => {
    fetchCalled = true;
    throw new Error('fetch should not be called while offline');
  }) as typeof fetch;

  try {
    const result = await parseJobWithAi('SWE Intern at Stripe\nLocation: Seattle');
    assert.equal(fetchCalled, false);
    assert.equal(result.source, 'local');
    assert.match(result.note || '', /offline/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalNavigator) {
      Object.defineProperty(globalThis, 'navigator', originalNavigator);
    }
  }
});

