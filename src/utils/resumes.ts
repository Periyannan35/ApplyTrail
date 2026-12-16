import { Job, ResumeVersion, UserSettings } from '../types';
import { makeId } from './dates';

/**
 * Ensures older saved workspaces always have at least one ResumeVersion
 * synchronized with settings.defaultResumeVersion / settings.resumeSummary.
 */
export function ensureResumeVersions(settings: UserSettings): ResumeVersion[] {
  if (Array.isArray(settings.resumeVersions) && settings.resumeVersions.length > 0) {
    return settings.resumeVersions;
  }
  const defaultName = settings.defaultResumeVersion?.trim() || 'Default_Resume.pdf';
  return [
    {
      id: makeId('rv'),
      name: defaultName,
      focus: settings.targetRole || 'General',
      skillsSummary: settings.resumeSummary || '',
      updatedAt: new Date().toISOString(),
    },
  ];
}

/**
 * Picks the exact skills/summary text corresponding to a job's resumeVersion,
 * falling back to the user's default resume version or legacy resumeSummary.
 */
export function getResumeProfileForJob(
  job: Pick<Job, 'resumeVersion'>,
  settings: UserSettings
): { name: string; skillsSummary: string } {
  const versions = settings.resumeVersions || [];
  const jobName = (job.resumeVersion || '').trim().toLowerCase();

  if (jobName) {
    const exact = versions.find((v) => v.name.trim().toLowerCase() === jobName);
    if (exact && exact.skillsSummary.trim()) {
      return { name: exact.name, skillsSummary: exact.skillsSummary };
    }
  }

  const defName = (settings.defaultResumeVersion || '').trim().toLowerCase();
  const def = versions.find((v) => v.name.trim().toLowerCase() === defName) || versions[0];
  if (def && def.skillsSummary.trim()) {
    return { name: def.name, skillsSummary: def.skillsSummary };
  }

  return {
    name: settings.defaultResumeVersion || 'Default resume',
    skillsSummary: settings.resumeSummary || '',
  };
}

export interface ResumeStatsRow {
  version: ResumeVersion;
  totalJobs: number;
  submitted: number;
  responses: number;
  interviews: number;
  offers: number;
  responseRate: number;
}

export function computeResumeStats(
  jobs: Job[],
  versions: ResumeVersion[]
): ResumeStatsRow[] {
  return versions.map((version) => {
    const key = version.name.trim().toLowerCase();
    const matched = jobs.filter((j) => (j.resumeVersion || '').trim().toLowerCase() === key);
    const submitted = matched.filter((j) => j.status !== 'Wishlist');
    const responses = submitted.filter((j) =>
      ['OA / Assessment', 'Interview', 'Offer', 'Rejected'].includes(j.status)
    );
    const interviews = matched.filter((j) =>
      ['Interview', 'Offer'].includes(j.status)
    ).length;
    const offers = matched.filter((j) => j.status === 'Offer').length;
    const responseRate =
      submitted.length > 0 ? Math.round((responses.length / submitted.length) * 100) : 0;

    return {
      version,
      totalJobs: matched.length,
      submitted: submitted.length,
      responses: responses.length,
      interviews,
      offers,
      responseRate,
    };
  });
}
