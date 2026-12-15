import { Job, UserSettings } from '../types';
import { addDaysStr, todayStr } from './dates';

export function createDefaultSettings(email: string): UserSettings {
  const namePart = email.split('@')[0]?.replace(/[._-]+/g, ' ') || '';
  const displayName = namePart
    ? namePart
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0].toUpperCase() + p.slice(1))
        .join(' ')
    : 'Student';

  const nowIso = new Date().toISOString();
  const sweSummary =
    'Computer Science student skilled in TypeScript, React, Next.js, Node.js, Python, SQL, PostgreSQL, REST APIs, Git, Docker, Data Structures & Algorithms, and System Design fundamentals. Built full-stack web apps with authentication, caching, and automated testing.';
  const feSummary =
    'Frontend-focused CS student experienced in TypeScript, React, Next.js, Tailwind CSS, HTML, CSS, Accessibility, Web Performance profiling, GraphQL, Vite, and Playwright testing. Built fast, responsive design systems and interactive dashboards.';

  return {
    displayName,
    targetRole: 'Software Engineering Intern / New Grad',
    defaultResumeVersion: 'SWE_Resume_v3.pdf',
    resumeSummary: sweSummary,
    resumeVersions: [
      {
        id: 'rv_swe_v3',
        name: 'SWE_Resume_v3.pdf',
        focus: 'Full-Stack / Backend SWE',
        skillsSummary: sweSummary,
        updatedAt: nowIso,
      },
      {
        id: 'rv_fe_v2',
        name: 'Frontend_Resume_v2.pdf',
        focus: 'Frontend / Product Engineering',
        skillsSummary: feSummary,
        updatedAt: nowIso,
      },
    ],
    followUpDays: 7,
    staleDays: 14,
    darkMode: false,
  };
}

export function createSampleJobs(): Job[] {
  const today = todayStr();
  const isoDaysAgo = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  };

  return [
    {
      id: 'sample_stripe',
      company: 'Stripe',
      role: 'Software Engineering Intern',
      jobLink: 'https://stripe.com/jobs/university',
      appliedDate: addDaysStr(today, -9),
      status: 'Interview',
      deadlineDate: addDaysStr(today, 2),
      deadlineLabel: 'Interview',
      location: 'San Francisco, CA (Hybrid)',
      salary: '$8,600 / mo + housing',
      resumeVersion: 'SWE_Resume_v3.pdf',
      priority: 'High',
      skills: ['TypeScript', 'React', 'Ruby', 'SQL', 'REST APIs', 'Distributed Systems'],
      description:
        'Work with product and infrastructure engineers to design, build, and ship reliable payment APIs and merchant dashboard experiences. Requirements: strong fundamentals in TypeScript or Ruby, React, SQL, REST APIs, testing, and debugging distributed systems.',
      notes: 'Passed technical screen! Next round is 45-min integration coding + behavioral with hiring manager.',
      timeline: [
        { id: 't_s1', from: null, to: 'Applied', at: isoDaysAgo(9), note: 'Applied via university portal' },
        { id: 't_s2', from: 'Applied', to: 'OA / Assessment', at: isoDaysAgo(6), note: 'HackerRank invite received' },
        { id: 't_s3', from: 'OA / Assessment', to: 'Interview', at: isoDaysAgo(2), note: 'Moved to hiring manager round' },
      ],
      createdAt: isoDaysAgo(9),
      updatedAt: isoDaysAgo(2),
      statusChangedAt: isoDaysAgo(2),
      isSample: true,
    },
    {
      id: 'sample_vercel',
      company: 'Vercel',
      role: 'Frontend Engineer Intern',
      jobLink: 'https://vercel.com/careers',
      appliedDate: addDaysStr(today, -5),
      status: 'OA / Assessment',
      deadlineDate: addDaysStr(today, 1),
      deadlineLabel: 'OA',
      location: 'Remote (US)',
      salary: '$7,500 / mo',
      resumeVersion: 'Frontend_Resume_v2.pdf',
      priority: 'High',
      skills: ['React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'Web Performance', 'GraphQL'],
      description:
        'Join the dashboard engineering team to improve developer workflows. Looking for experience with React, Next.js, TypeScript, Tailwind CSS, GraphQL, accessibility, and Web Performance profiling.',
      notes: 'Take-home UI challenge link arrived yesterday. Due tomorrow at 11:59 PM.',
      timeline: [
        { id: 't_v1', from: null, to: 'Applied', at: isoDaysAgo(5), note: 'Submitted with portfolio link' },
        { id: 't_v2', from: 'Applied', to: 'OA / Assessment', at: isoDaysAgo(1), note: 'Take-home received' },
      ],
      createdAt: isoDaysAgo(5),
      updatedAt: isoDaysAgo(1),
      statusChangedAt: isoDaysAgo(1),
      isSample: true,
    },
    {
      id: 'sample_linear',
      company: 'Linear',
      role: 'Product Engineer (New Grad)',
      jobLink: 'https://linear.app/careers',
      appliedDate: addDaysStr(today, -10),
      status: 'Applied',
      deadlineDate: '',
      location: 'Remote',
      salary: '$145k – $165k + equity',
      resumeVersion: 'Frontend_Resume_v2.pdf',
      priority: 'Medium',
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'GraphQL', 'Sync Engines'],
      description:
        'Build ultra-fast product experiences that software teams use every day. Stack includes TypeScript, React, Node.js, PostgreSQL, and local-first sync engines.',
      notes: 'Sent note to recruiter on LinkedIn after applying.',
      timeline: [
        { id: 't_l1', from: null, to: 'Applied', at: isoDaysAgo(10), note: 'Applied directly on careers page' },
      ],
      createdAt: isoDaysAgo(10),
      updatedAt: isoDaysAgo(10),
      statusChangedAt: isoDaysAgo(10),
      isSample: true,
    },
    {
      id: 'sample_datadog',
      company: 'Datadog',
      role: 'Backend Engineering Intern',
      jobLink: 'https://careers.datadoghq.com',
      appliedDate: addDaysStr(today, -18),
      status: 'Applied',
      deadlineDate: '',
      location: 'New York, NY',
      salary: '$8,200 / mo',
      resumeVersion: 'SWE_Resume_v3.pdf',
      priority: 'Medium',
      skills: ['Python', 'Go', 'PostgreSQL', 'Docker', 'Kubernetes', 'Redis'],
      description:
        'Build high-throughput ingestion pipelines and APIs processing billions of metrics per day. Experience with Python or Go, Docker, Kubernetes, PostgreSQL, and Redis preferred.',
      notes: 'No response yet after 18 days. Should follow up once or mark ghosted.',
      timeline: [
        { id: 't_d1', from: null, to: 'Applied', at: isoDaysAgo(18), note: 'Applied via career fair link' },
      ],
      createdAt: isoDaysAgo(18),
      updatedAt: isoDaysAgo(18),
      statusChangedAt: isoDaysAgo(18),
      isSample: true,
    },
    {
      id: 'sample_notion',
      company: 'Notion',
      role: 'Full-Stack Software Intern',
      jobLink: 'https://www.notion.so/careers',
      appliedDate: addDaysStr(today, -22),
      status: 'Offer',
      deadlineDate: addDaysStr(today, 5),
      deadlineLabel: 'Offer Deadline',
      location: 'San Francisco, CA',
      salary: '$9,000 / mo + $2k stipend',
      resumeVersion: 'SWE_Resume_v3.pdf',
      priority: 'High',
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Redis', 'System Design'],
      description:
        'Collaborate with product designers and engineers on real-time collaborative editor features and workspace permissions using TypeScript, React, Node.js, PostgreSQL, and Redis.',
      notes: 'Verbal offer received! Waiting on final written letter before deciding.',
      timeline: [
        { id: 't_n1', from: null, to: 'Applied', at: isoDaysAgo(22), note: 'Referral from alumni' },
        { id: 't_n2', from: 'Applied', to: 'Interview', at: isoDaysAgo(12), note: 'Skipped OA via referral' },
        { id: 't_n3', from: 'Interview', to: 'Offer', at: isoDaysAgo(1), note: 'Offer call with recruiter!' },
      ],
      createdAt: isoDaysAgo(22),
      updatedAt: isoDaysAgo(1),
      statusChangedAt: isoDaysAgo(1),
      isSample: true,
    },
    {
      id: 'sample_figma',
      company: 'Figma',
      role: 'Software Engineer Intern, Design Systems',
      jobLink: 'https://www.figma.com/careers',
      appliedDate: '',
      status: 'Wishlist',
      deadlineDate: addDaysStr(today, 6),
      deadlineLabel: 'Application Deadline',
      location: 'San Francisco, CA / New York, NY',
      salary: '$8,800 / mo',
      resumeVersion: 'Frontend_Resume_v2.pdf',
      priority: 'Low',
      skills: ['TypeScript', 'React', 'CSS', 'WebGL', 'C++', 'Accessibility'],
      description:
        'Improve core UI primitives, design token pipelines, and high-frame-rate canvas interactions. Strong TypeScript, React, CSS, Accessibility, and familiarity with WebGL or C++ is a plus.',
      notes: 'Update portfolio case study before applying this weekend.',
      timeline: [
        { id: 't_f1', from: null, to: 'Wishlist', at: isoDaysAgo(2), note: 'Saved to apply soon' },
      ],
      createdAt: isoDaysAgo(2),
      updatedAt: isoDaysAgo(2),
      statusChangedAt: isoDaysAgo(2),
      isSample: true,
    },
  ];
}
