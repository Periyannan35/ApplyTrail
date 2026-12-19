import {
  FollowUpEmailResult,
  InterviewPrepResult,
  Job,
  JobStatus,
  ParsedJobDraft,
  ResumeMatchResult,
} from '../types';
import { isValidDateStr, todayStr } from './dates';
import { safeExternalUrl } from './security';

const KNOWN_SKILLS = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'Vite',
  'Tailwind CSS', 'CSS', 'HTML', 'Node.js', 'Express', 'NestJS', 'Python', 'Django',
  'Flask', 'FastAPI', 'Java', 'Spring Boot', 'C++', 'C#', '.NET', 'Go', 'Rust', 'Ruby',
  'PHP', 'SQL', 'NoSQL', 'PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Supabase',
  'Firebase', 'Prisma', 'Drizzle', 'GraphQL', 'gRPC', 'REST APIs', 'WebSockets', 'RabbitMQ',
  'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Git', 'CI/CD', 'GitHub Actions', 'Linux',
  'Terraform', 'Machine Learning', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy',
  'NLP', 'LLMs', 'LangChain', 'OpenAI', 'System Design', 'Distributed Systems',
  'Data Structures', 'Algorithms', 'Testing', 'Jest', 'Vitest', 'Playwright', 'Cypress',
  'Figma', 'Accessibility', 'Web Performance', 'WebGL', 'Swift', 'SwiftUI', 'Kotlin',
  'Jetpack Compose', 'Flutter', 'React Native', 'Spark', 'Kafka', 'Airflow', 'Snowflake',
  'dbt', 'Tableau', 'Power BI', 'Excel',
];

const MONTHS: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const ATS_DOMAINS = /^(gmail|outlook|hotmail|yahoo|icloud|proton|greenhouse|greenhouse-mail|lever|ashbyhq|workday|myworkday|icims|smartrecruiters|jobvite|breezy|bamboohr|rippling|linkedin|handshake|indeed|wellfound|angel|noreply|no-reply)$/i;

const GENERIC_COMPANY_NOISE = /^(hi|hello|dear|thanks|thank you|team|recruiting|talent|careers|hiring|hr|update|application|interview|offer|confirmation|your|the|re|fwd)$/i;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function titleCaseClean(s: string): string {
  const cleaned = s
    .replace(/\b(inc\.?|llc\.?|ltd\.?|corp\.?|recruiting|talent|careers|team|hiring|notifications?)\b/gi, '')
    .replace(/[\s,.-]+$/g, '')
    .replace(/^[\s,.-]+/g, '')
    .trim();
  if (!cleaned) return '';
  if (cleaned === cleaned.toLowerCase()) {
    return cleaned
      .split(/\s+/)
      .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
      .join(' ');
  }
  return cleaned;
}

export function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const pattern = new RegExp(`(?:^|[^a-zA-Z0-9+#.])${escapeRegExp(skill)}(?:$|[^a-zA-Z0-9+#])`, 'i');
    if (pattern.test(text)) {
      found.push(skill);
    }
  }
  return found;
}

function inferStatus(text: string): JobStatus {
  const t = text.toLowerCase();

  // Rejection checked before interview/offer words ("not moving forward with your interview")
  if (
    /(unfortunately|not moving forward|will not be moving|won't be moving|other candidates|more closely match|regret to inform|decided not to proceed|unable to offer|no longer under consideration|position has been filled|role has been filled|application status:\s*not selected)/.test(
      t
    )
  ) {
    return 'Rejected';
  }
  if (
    /(we('re| are) (delighted|pleased|thrilled|excited|happy) to offer|formal offer|offer letter|verbal offer|extend an offer|congratulations.*offer|welcome to the team.*offer)/.test(
      t
    )
  ) {
    return 'Offer';
  }
  if (
    /(schedule.*interview|invite you to (?:an? )?interview|technical (?:interview|screen)|hiring manager (?:call|chat|round)|phone screen|video (?:call|interview)|final round|onsite|superday|zoom interview|google meet|moving to the next (?:step|stage|round))/.test(
      t
    )
  ) {
    return 'Interview';
  }
  if (
    /(online assessment|hackerrank|codesignal|codility|karat|hirevue|take[- ]home|coding (?:challenge|test|assessment)|technical assessment|skills assessment|complete your assessment|\boa\b)/.test(
      t
    )
  ) {
    return 'OA / Assessment';
  }
  if (
    /(thank you for applying|thanks for applying|thank you for your interest|received your application|application confirmation|application submitted|successfully applied|your application (?:to|for|with)|we('ve| have) received your resume)/.test(
      t
    )
  ) {
    return 'Applied';
  }
  return 'Wishlist';
}

function extractDate(text: string): string {
  const isoMatch = text.match(
    /(?:deadline|due|by|before|expires?|complete by|interview|scheduled|on)?[:\s]*\b(20\d{2}-\d{2}-\d{2})\b/i
  );
  if (isoMatch && isValidDateStr(isoMatch[1])) return isoMatch[1];

  // MM/DD/YYYY or DD/MM/YYYY (auto-flips when first number > 12 for UK/India/EU emails)
  const slashMatch = text.match(
    /(?:deadline|due|by|before|date|on|interview|expires?|complete)[:\s]+(\d{1,2})\/(\d{1,2})\/(20\d{2})/i
  );
  if (slashMatch) {
    const [, a, b, y] = slashMatch;
    const first = Number(a);
    const second = Number(b);
    const mm = first > 12 && second <= 12 ? second : first;
    const dd = first > 12 && second <= 12 ? first : second;
    const candidate = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (isValidDateStr(candidate)) return candidate;
  }

  // "Month DD, YYYY" with explicit deadline/schedule keyword first
  const wordDateMatch = text.match(
    /(?:deadline|due|by|before|expires?|scheduled for|complete by|on)[:\s]+(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?/i
  );
  if (wordDateMatch) {
    const m = MONTHS[wordDateMatch[1].toLowerCase()];
    const d = wordDateMatch[2].padStart(2, '0');
    const y = wordDateMatch[3] || String(new Date().getFullYear());
    const candidate = m ? `${y}-${m}-${d}` : '';
    if (isValidDateStr(candidate)) return candidate;
  }

  // "DD Month YYYY" (common in UK/EU/India emails)
  const dmyMatch = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s*(20\d{2}))?\b/i
  );
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = MONTHS[dmyMatch[2].toLowerCase()];
    const y = dmyMatch[3] || String(new Date().getFullYear());
    const candidate = m ? `${y}-${m}-${d}` : '';
    if (isValidDateStr(candidate)) return candidate;
  }

  const fallbackWord = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i
  );
  if (fallbackWord) {
    const m = MONTHS[fallbackWord[1].toLowerCase()];
    const d = fallbackWord[2].padStart(2, '0');
    const y = fallbackWord[3] || String(new Date().getFullYear());
    const candidate = m ? `${y}-${m}-${d}` : '';
    if (isValidDateStr(candidate)) return candidate;
  }
  return '';
}

function extractSalary(text: string): string {
  const labeled = text.match(
    /(?:salary|compensation|stipend|pay|hourly rate|ctc|package)[:\s]+((?:CA\$|US\$|[$£€₹])\s?[\d,]+(?:\.\d{1,2})?(?:\s*[kKmM])?(?:\s*[-–—to]+\s*(?:CA\$|US\$|[$£€₹])?\s?[\d,]+(?:\.\d{1,2})?(?:\s*[kKmM])?)?(?:\s*(?:\/|\s*per\s*)\s*(?:hr|hour|wk|week|mo|month|yr|year|annum)|\s*(?:LPA|lakhs?))?)/i
  );
  if (labeled) return labeled[1].trim();

  const generic = text.match(
    /((?:CA\$|US\$|[$£€])\s?[\d,]+(?:\.\d{1,2})?(?:\s*[kK])?(?:\s*[-–—to]+\s*(?:CA\$|US\$|[$£€])?\s?[\d,]+(?:\.\d{1,2})?(?:\s*[kK])?)?(?:\s*(?:\/|\s*per\s*)\s*(?:hr|hour|mo|month|yr|year|annum)))/i
  );
  if (generic) return generic[1].trim();

  const inrMatch = text.match(/(₹\s*[\d,.]+\s*(?:LPA|lakhs?|\/mo|per month|\/yr)?|\b\d+(?:\.\d+)?\s*(?:[-–]\s*\d+(?:\.\d+)?)?\s*LPA\b)/i);
  if (inrMatch) return inrMatch[1].trim();

  return '';
}

function extractUrl(text: string): string {
  const matches = text.match(/https?:\/\/[^\s)>"'\]]+/gi) || [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?}\]]+$/, '');
    // Prefer careers/job links over unsubscribe/tracking links
    if (/(unsubscribe|privacy|terms|optout|mailto|logo|image|badge)/i.test(cleaned)) continue;
    const safe = safeExternalUrl(cleaned);
    if (safe) return safe;
  }
  return '';
}

function extractLocation(text: string): string {
  const labeled = text.match(/(?:location|where|office|workplace|based in)[:\s]+([^\n|•;]{2,48})/i);
  if (labeled) return labeled[1].replace(/[.)]+$/, '').trim();

  const remoteRegion = text.match(/\b(remote\s*\([^)]{2,24}\)|hybrid\s*[-–—/]\s*[A-Za-z ,]{2,26})\b/i);
  if (remoteRegion) return remoteRegion[1].trim();

  const cityMatch = text.match(
    /\b(San Francisco,?\s*CA|New York,?\s*NY|Seattle,?\s*WA|Austin,?\s*TX|Boston,?\s*MA|Chicago,?\s*IL|Los Angeles,?\s*CA|Denver,?\s*CO|Atlanta,?\s*GA|San Jose,?\s*CA|Mountain View,?\s*CA|Palo Alto,?\s*CA|Sunnyvale,?\s*CA|Toronto,?\s*ON|Vancouver,?\s*BC|London,?\s*UK|Dublin,?\s*IE|Berlin|Amsterdam|Bengaluru|Bangalore|Hyderabad|Mumbai|Pune|Chennai|Noida|Gurugram|Gurgaon|Singapore)\b/i
  );
  if (cityMatch) return cityMatch[1].trim();

  if (/\bremote\b/i.test(text)) {
    return /\bhybrid\b/i.test(text) ? 'Hybrid / Remote' : 'Remote';
  }
  return '';
}

function stripSubjectNoise(subject: string): string {
  return subject
    .replace(/^(?:re|fwd|fw):\s*/gi, '')
    .replace(/^(?:update on your application|your application|thank you for applying|thanks for applying|application received|application confirmation|invitation to interview|interview invitation|online assessment|coding challenge)\s*(?:for|to|with|at|:|-|–|—)?\s*/i, '')
    .trim();
}

function extractCompanyAndRole(text: string): { company: string; role: string } {
  let company = '';
  let role = '';

  // 1. Explicit labels
  const compLabel = text.match(/(?:^|\n)\s*(?:company|organization|employer)[:\s]+([^\n|,]{2,48})/i);
  if (compLabel) company = titleCaseClean(compLabel[1]);

  const roleLabel = text.match(/(?:^|\n)\s*(?:role|position|job title|title)[:\s]+([^\n|,]{2,64})/i);
  if (roleLabel) role = roleLabel[1].trim();

  // 2. From: display name (handles ATS like "Stripe Recruiting" <noreply@greenhouse.io>)
  if (!company) {
    const fromDisplay = text.match(/(?:^|\n)from:\s*"?([^"<\n]{2,48}?)"?\s*</i);
    if (fromDisplay) {
      const candidate = titleCaseClean(fromDisplay[1]);
      if (candidate && !GENERIC_COMPANY_NOISE.test(candidate) && !ATS_DOMAINS.test(candidate)) {
        company = candidate;
      }
    }
  }

  // 3. Natural phrasing: "<Role> at <Company>"
  if (!role || !company) {
    const atMatch = text.match(
      /(?:applying (?:to|for)(?: the)?|application (?:for|to)(?: the)?|interest in(?: the)?|interview(?: invitation)? for(?: the)?|offer for(?: the)?|assessment for(?: the)?|challenge for(?: the)?|considered for(?: the)?)\s+([A-Za-z0-9 &/(),.-]{3,60}?)\s+(?:at|with|@)\s+([A-Z][A-Za-z0-9 &.'-]{1,36}?)(?:[.,!\n(]|$)/i
    );
    if (atMatch) {
      if (!role) role = atMatch[1].replace(/\b(?:role|position|opportunity|internship)\b$/i, (m) => (m.toLowerCase() === 'internship' ? m : '')).trim();
      if (!company) company = titleCaseClean(atMatch[2]);
    }
  }

  // 4. Subject line split ("Company - Role" or "Role | Company")
  const subjectMatch = text.match(/(?:^|\n)subject:\s*(.+)/i);
  const candidateLine = stripSubjectNoise(
    (subjectMatch ? subjectMatch[1] : text.split('\n').find((l) => l.trim().length > 2) || '').trim()
  );

  if (!company || !role) {
    const dashParts = candidateLine.split(/\s+[-–—|@]\s+/);
    if (dashParts.length >= 2) {
      const a = dashParts[0].trim();
      const b = dashParts[1].trim();
      const aLooksRole = /\b(engineer|intern|developer|analyst|designer|manager|scientist|architect|new grad|sde|swe)\b/i.test(a);
      const bLooksRole = /\b(engineer|intern|developer|analyst|designer|manager|scientist|architect|new grad|sde|swe)\b/i.test(b);
      if (aLooksRole && !bLooksRole) {
        if (!role) role = a;
        if (!company) company = titleCaseClean(b);
      } else if (bLooksRole && !aLooksRole) {
        if (!company) company = titleCaseClean(a);
        if (!role) role = b;
      } else {
        if (!company) company = titleCaseClean(a);
        if (!role) role = b;
      }
    } else if (/\s+at\s+/i.test(candidateLine)) {
      const [rPart, cPart] = candidateLine.split(/\s+at\s+/i);
      if (!role && rPart) role = rPart.trim();
      if (!company && cPart) company = titleCaseClean(cPart);
    }
  }

  // 5. Email signature: "The <Company> Recruiting Team" or "— <Company> Team"
  if (!company) {
    const sigMatch = text.match(/(?:the\s+|[-—]\s*)([A-Z][A-Za-z0-9&.' -]{1,28}?)\s+(?:recruiting|talent|hiring|careers)\s+team\b/i);
    if (sigMatch) company = titleCaseClean(sigMatch[1]);
  }

  // 6. Email domain fallback (skipping common ATS & free mail domains)
  if (!company) {
    const fromDomain = text.match(/(?:^|\n)from:.*@([a-z0-9-]+)\.(?:com|io|ai|co|app|dev|org|net)/i);
    if (fromDomain && !ATS_DOMAINS.test(fromDomain[1])) {
      company = titleCaseClean(fromDomain[1]);
    }
  }

  // 7. Role title fallback scan
  if (!role) {
    const roleHint = text.match(
      /\b((?:Software|Frontend|Front[- ]End|Backend|Back[- ]End|Full[- ]Stack|Product|Data|Machine Learning|ML|AI|Cloud|DevOps|Site Reliability|SRE|Platform|Mobile|iOS|Android|Security|Embedded|UX|UI|Systems)\s+(?:Engineer(?:ing)?|Developer|Intern|Scientist|Analyst|Designer|Architect)(?:\s+Intern|\s*\(New Grad\)|\s+New Grad)?|\b(?:SWE|SDE)\s*(?:Intern|New Grad|I{1,2})\b)/i
    );
    if (roleHint) role = roleHint[1].trim();
  }

  if (company && GENERIC_COMPANY_NOISE.test(company)) company = '';

  return {
    company: company.slice(0, 60),
    role: role.replace(/[.,;:\s]+$/, '').slice(0, 80),
  };
}

export function parseJobTextLocal(text: string): ParsedJobDraft {
  const { company, role } = extractCompanyAndRole(text);
  const status = inferStatus(text);
  const deadlineDate = status === 'Applied' || status === 'Rejected' ? '' : extractDate(text);
  const appliedDate = status === 'Wishlist' ? '' : todayStr();
  const salary = extractSalary(text);
  const location = extractLocation(text);
  const jobLink = extractUrl(text);
  const skills = extractSkills(text);
  const snippetSource = text.replace(/^(?:from|to|cc|date|subject):.*$/gim, '').replace(/\s+/g, ' ').trim();
  const firstSnippet = snippetSource.slice(0, 140);

  return {
    company,
    role,
    location,
    deadlineDate,
    appliedDate,
    salary,
    jobLink,
    skills,
    status,
    notes: firstSnippet ? `Imported snippet: ${firstSnippet}${snippetSource.length > 140 ? '…' : ''}` : '',
    rawText: text,
  };
}

export function parseEmailsBulkLocal(rawText: string): ParsedJobDraft[] {
  let chunks: string[] = [];
  if (/\n\s*(?:---+|\*{3,}|===+)\s*\n/.test(rawText)) {
    chunks = rawText.split(/\n\s*(?:---+|\*{3,}|===+)\s*\n/);
  } else if ((rawText.match(/(?:^|\n)from:/gi) || []).length >= 2) {
    chunks = rawText.split(/(?=(?:^|\n)from:)/i);
  } else if ((rawText.match(/(?:^|\n)subject:/gi) || []).length >= 2) {
    chunks = rawText.split(/(?=(?:^|\n)subject:)/i);
  } else {
    chunks = rawText.split(/\n{3,}/);
  }

  return chunks
    .map((c) => c.trim())
    .filter((c) => c.length > 15)
    .map((chunk) => parseJobTextLocal(chunk))
    .filter((item) => item.company || item.role);
}

export function generateFollowUpEmailLocal(
  job: Pick<Job, 'company' | 'role' | 'status' | 'appliedDate'>,
  candidateName: string,
  emailType: string = 'auto'
): FollowUpEmailResult {
  const signOff = candidateName?.trim() || '[Your Name]';
  const mode =
    emailType !== 'auto'
      ? emailType
      : job.status === 'Interview' || job.status === 'Offer'
        ? 'thank-you'
        : job.status === 'Wishlist'
          ? 'intro'
          : 'follow-up';

  if (mode === 'thank-you') {
    return {
      subject: `Thank you — ${job.role} at ${job.company}`,
      body: `Hi [Hiring Manager / Recruiter Name],\n\nThank you so much for taking the time to speak with me about the ${job.role} role at ${job.company}. I really enjoyed learning more about the team and the problems you're working on.\n\nOur conversation made me even more excited about the opportunity to contribute. Please let me know if there's any additional information I can share on my end.\n\nBest regards,\n${signOff}`,
      source: 'local',
      note: 'Generated locally (AI key not set)',
    };
  }

  if (mode === 'intro') {
    return {
      subject: `Interest in ${job.role} at ${job.company}`,
      body: `Hi [Recruiter Name],\n\nI'm reaching out because I'm very interested in the ${job.role} opportunity at ${job.company}. I've been following your team's work and believe my background aligns well with what you're looking for.\n\nI'd love to learn more about the team and upcoming timeline if you have a few minutes this week. Thank you for your time!\n\nBest,\n${signOff}`,
      source: 'local',
      note: 'Generated locally (AI key not set)',
    };
  }

  return {
    subject: `Following up on my ${job.role} application`,
    body: `Hi [Recruiter / Team Name],\n\nI hope you're having a great week! I wanted to briefly follow up on my application for the ${job.role} position at ${job.company}${job.appliedDate ? ` submitted on ${job.appliedDate}` : ''}.\n\nI'm still very excited about the role and would love to share any additional details or take the next step when you're ready. Thank you for your time and consideration.\n\nBest regards,\n${signOff}`,
    source: 'local',
    note: 'Generated locally (AI key not set)',
  };
}

export function generateInterviewPrepLocal(job: Pick<Job, 'company' | 'role' | 'description' | 'skills'>): InterviewPrepResult {
  const skills = job.skills.length > 0 ? job.skills : extractSkills(job.description || job.role);
  const topA = skills[0] || 'your core language';
  const topB = skills[1] || 'system design fundamentals';
  const roleLabel = job.role || 'this role';
  const companyLabel = job.company || 'our company';

  return {
    questions: [
      {
        question: `Walk me through a project where you used ${topA} to solve a real problem. What trade-offs did you make?`,
        hint: 'Focus on architecture, one tough bug you debugged, and measurable impact.',
      },
      {
        question: `Why are you interested in the ${roleLabel} role at ${companyLabel} specifically?`,
        hint: 'Mention a concrete product detail or engineering challenge relevant to the company.',
      },
      {
        question: `How would you approach designing and testing a feature involving ${topB}?`,
        hint: 'Cover edge cases, error handling, performance, and how you verify correctness.',
      },
      {
        question: 'Tell me about a time you disagreed with a teammate or changed your approach after feedback.',
        hint: 'Use STAR format (Situation, Task, Action, Result) and keep the tone collaborative.',
      },
      {
        question: `If you had to improve an existing system from day one as a ${roleLabel}, what would you look at first?`,
        hint: 'Show curiosity about readability, observability, user pain points, and team conventions.',
      },
    ],
    topics:
      skills.length > 0
        ? [...skills.slice(0, 5), 'Behavioral STAR stories', 'Company product deep-dive']
        : ['Data structures & algorithms', 'Core project walkthroughs', 'REST APIs & databases', 'Debugging & testing', 'Behavioral STAR stories'],
    quickTip: `Keep two crisp 2-minute project stories ready that highlight ${topA} and collaboration, plus 2 thoughtful questions to ask the interviewer.`,
    source: 'local',
    note: 'Generated locally (AI key not set)',
  };
}

export function computeResumeMatchLocal(
  resumeSummary: string,
  job: Pick<Job, 'description' | 'skills' | 'role'>
): ResumeMatchResult {
  const resumeText = (resumeSummary || '').toLowerCase();
  if (!resumeText.trim()) {
    return {
      score: 0,
      matchedSkills: [],
      missingSkills: job.skills.slice(0, 8),
      suggestion: 'Paste your skills or resume summary in Settings to see live match percentages.',
      source: 'local',
    };
  }

  const jobSkillsSet = new Set<string>(job.skills);
  for (const s of extractSkills(`${job.role} ${job.description}`)) {
    jobSkillsSet.add(s);
  }
  const jobSkills = Array.from(jobSkillsSet);

  if (jobSkills.length === 0) {
    return {
      score: 72,
      matchedSkills: [],
      missingSkills: [],
      suggestion: 'Add a job description or required skills for a sharper skill match score.',
      source: 'local',
    };
  }

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of jobSkills) {
    const pattern = new RegExp(`(?:^|[^a-zA-Z0-9+#.])${escapeRegExp(skill.toLowerCase())}(?:$|[^a-zA-Z0-9+#])`, 'i');
    if (pattern.test(resumeText)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const score = Math.round((matchedSkills.length / jobSkills.length) * 100);
  const suggestion =
    missingSkills.length > 0
      ? `Consider highlighting experience with ${missingSkills.slice(0, 3).join(', ')} if you have used them.`
      : 'Strong keyword alignment! Make sure your resume bullets quantify impact for these skills.';

  return {
    score,
    matchedSkills,
    missingSkills,
    suggestion,
    source: 'local',
  };
}
