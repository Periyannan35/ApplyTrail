import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const ALLOWED_STATUSES = [
  'Wishlist',
  'Applied',
  'OA / Assessment',
  'Interview',
  'Offer',
  'Rejected',
  'Ghosted',
];

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_AI_API_KEY' || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sendAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'Unexpected AI service error';
  const statusMatch =
    typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
      ? err.status
      : 500;
  const code =
    statusMatch === 401 || statusMatch === 403
      ? 'API_KEY_INVALID'
      : statusMatch === 429
        ? 'RATE_LIMITED'
        : statusMatch === 504
          ? 'TIMEOUT'
          : 'AI_ERROR';
  console.error('[AI API error]', statusMatch, message);
  const safeMessage =
    statusMatch === 401 || statusMatch === 403
      ? 'AI service authentication failed.'
      : statusMatch === 429
        ? 'AI service rate limit reached. Please try again shortly.'
        : statusMatch === 504
          ? 'AI service timed out. Falling back to local mode.'
          : 'AI service request failed. Falling back to local mode.';
  res.status(statusMatch >= 400 && statusMatch < 600 ? statusMatch : 500).json({
    error: safeMessage,
    code,
  });
}

const AI_TIMEOUT_MS = 25_000;

async function withTimeout<T>(promise: Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('AI request timed out') as Error & { status?: number };
          err.status = 504;
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isValidCalendarDate(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

function safeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function sanitizeStringArray(raw: unknown, maxItems = 20, maxLen = 60): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanJsonText(raw: string | undefined): string {
  const text = (raw ?? '').trim();
  if (!text) return '{}';
  if (text.startsWith('```')) {
    return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return text;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic response security headers (omitting X-Frame-Options for iframe previews)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Lightweight in-memory rate limit for /api/ai/* routes (30 requests / minute per IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;

app.use('/api/ai', (req, res, next) => {
  // Reject cross-origin browser requests when an Origin header is supplied
  const originHeader = req.get('origin');
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      const requestHost = (req.get('x-forwarded-host') || req.get('host') || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const appUrlHost = process.env.APP_URL
        ? (() => {
            try {
              return new URL(process.env.APP_URL).host.toLowerCase();
            } catch {
              return '';
            }
          })()
        : '';
      if (originHost !== requestHost && (!appUrlHost || originHost !== appUrlHost)) {
        res.status(403).json({ error: 'Cross-origin request blocked.', code: 'FORBIDDEN' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid Origin header.', code: 'FORBIDDEN' });
      return;
    }
  }

  const now = Date.now();
  const key = req.ip || 'unknown';
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (rateBuckets.size > 500) {
      for (const [k, v] of rateBuckets) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    next();
    return;
  }
  if (entry.count >= RATE_LIMIT) {
    res.status(429).json({
      error: 'Too many AI requests. Please wait a minute and try again.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  entry.count += 1;
  next();
});

app.use(express.json({ limit: '1mb' }));

// Graceful error handler for malformed JSON bodies
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.', code: 'BAD_REQUEST' });
      return;
    }
    next(err);
  }
);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: getAiClient() !== null,
  });
});

app.post('/api/ai/parse-job', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI API key is not configured.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!rawText) {
    res.status(400).json({ error: 'Please provide text to parse.', code: 'BAD_REQUEST' });
    return;
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Today's date is ${today}. Extract structured job application details from the following pasted text (which may be a job description, application confirmation email, OA invite, interview invite, offer letter, or rejection email). If a field is not mentioned, return an empty string "" (or [] for skills). Infer the best status from ${JSON.stringify(ALLOWED_STATUSES)}. Format dates strictly as YYYY-MM-DD when identifiable.\n\n---\n${rawText.slice(0, 12000)}`,
        system_instruction:
          'You extract accurate job application fields into valid JSON. Never fabricate salary, dates, or URLs not supported by the text.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              company: { type: 'string' },
              role: { type: 'string' },
              location: { type: 'string' },
              deadlineDate: { type: 'string' },
              appliedDate: { type: 'string' },
              salary: { type: 'string' },
              jobLink: { type: 'string' },
              skills: { type: 'array', items: { type: 'string' } },
              status: { type: 'string' },
              notes: { type: 'string' },
            },
            required: ['company', 'role', 'status', 'skills'],
          },
        },
      })
    );

    const parsed = JSON.parse(cleanJsonText(interaction.output_text));
    const safeStatus = ALLOWED_STATUSES.includes(parsed.status) ? parsed.status : 'Applied';
    res.json({
      source: 'ai',
      data: {
        company: String(parsed.company || '').trim().slice(0, 160),
        role: String(parsed.role || '').trim().slice(0, 200),
        location: String(parsed.location || '').trim().slice(0, 160),
        deadlineDate: isValidCalendarDate(parsed.deadlineDate) ? parsed.deadlineDate : '',
        appliedDate: isValidCalendarDate(parsed.appliedDate) ? parsed.appliedDate : '',
        salary: String(parsed.salary || '').trim().slice(0, 120),
        jobLink: safeHttpUrl(parsed.jobLink),
        skills: sanitizeStringArray(parsed.skills, 16, 60),
        status: safeStatus,
        notes: String(parsed.notes || '').trim().slice(0, 2000),
      },
    });
  } catch (err) {
    sendAiError(res, err);
  }
});

app.post('/api/ai/parse-emails', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI API key is not configured.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!rawText) {
    res.status(400).json({ error: 'Please paste one or more emails.', code: 'BAD_REQUEST' });
    return;
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Today's date is ${today}. The user pasted one or multiple job-related emails from their inbox (applications, confirmations, OAs, interviews, offers, rejections). Extract every distinct job application event into an array of items. Ignore newsletters or unrelated emails. Pick status from ${JSON.stringify(ALLOWED_STATUSES)}. Format dates as YYYY-MM-DD when mentioned.\n\n---\n${rawText.slice(0, 16000)}`,
        system_instruction:
          'You parse bulk job search emails into clean structured records. Extract company, role, location, deadlineDate, salary, skills, status, and a concise 1-sentence note per email.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    company: { type: 'string' },
                    role: { type: 'string' },
                    location: { type: 'string' },
                    deadlineDate: { type: 'string' },
                    appliedDate: { type: 'string' },
                    salary: { type: 'string' },
                    skills: { type: 'array', items: { type: 'string' } },
                    status: { type: 'string' },
                    notes: { type: 'string' },
                  },
                  required: ['company', 'role', 'status'],
                },
              },
            },
            required: ['items'],
          },
        },
      })
    );

    const parsed = JSON.parse(cleanJsonText(interaction.output_text));
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    res.json({
      source: 'ai',
      items: items
        .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item: Record<string, unknown>) => ({
          company: String(item.company || '').trim().slice(0, 160),
          role: String(item.role || '').trim().slice(0, 200),
          location: String(item.location || '').trim().slice(0, 160),
          deadlineDate: isValidCalendarDate(item.deadlineDate) ? item.deadlineDate : '',
          appliedDate: isValidCalendarDate(item.appliedDate) ? item.appliedDate : today,
          salary: String(item.salary || '').trim().slice(0, 120),
          jobLink: safeHttpUrl(item.jobLink),
          skills: sanitizeStringArray(item.skills, 10, 60),
          status:
            typeof item.status === 'string' && ALLOWED_STATUSES.includes(item.status)
              ? item.status
              : 'Applied',
          notes: String(item.notes || '').trim().slice(0, 1000),
        }))
        .filter((i: { company: string; role: string }) => i.company || i.role),
    });
  } catch (err) {
    sendAiError(res, err);
  }
});

app.post('/api/ai/followup-email', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI API key is not configured.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const company = typeof req.body?.company === 'string' ? req.body.company.trim() : '';
  const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : 'Applied';
  const appliedDate = typeof req.body?.appliedDate === 'string' ? req.body.appliedDate : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 1000) : '';
  const candidateName =
    typeof req.body?.candidateName === 'string' ? req.body.candidateName.trim() : '';
  const allowedEmailTypes = ['auto', 'follow-up', 'thank-you', 'intro'];
  const rawEmailType = typeof req.body?.emailType === 'string' ? req.body.emailType.trim() : 'auto';
  const emailType = allowedEmailTypes.includes(rawEmailType) ? rawEmailType : 'auto';

  if (!company || !role) {
    res.status(400).json({ error: 'Company and role are required.', code: 'BAD_REQUEST' });
    return;
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Write a short, polite, ready-to-send email (under 140 words) for a student/candidate.\nCompany: ${company}\nRole: ${role}\nCurrent status: ${status}\nApplied date: ${appliedDate || 'recently'}\nEmail goal: ${emailType === 'auto' ? 'Choose best based on status (thank-you for Interview/Offer, polite follow-up for Applied/OA/Ghosted, intro/interest for Wishlist)' : emailType}\nContext notes: ${notes || 'None'}\nSign-off name: ${candidateName || '[Your Name]'}`,
        system_instruction:
          'Write concise, natural, warm professional emails with zero fluff, no buzzwords, and no placeholder brackets except [Your Name] when no name is provided.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subject: { type: 'string' },
              body: { type: 'string' },
            },
            required: ['subject', 'body'],
          },
        },
      })
    );

    const parsed = JSON.parse(cleanJsonText(interaction.output_text));
    res.json({
      source: 'ai',
      subject: String(parsed.subject || `Following up on ${role} application`).trim(),
      body: String(parsed.body || '').trim(),
    });
  } catch (err) {
    sendAiError(res, err);
  }
});

app.post('/api/ai/interview-prep', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI API key is not configured.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const company = typeof req.body?.company === 'string' ? req.body.company.trim() : '';
  const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
  const description =
    typeof req.body?.description === 'string' ? req.body.description.slice(0, 8000) : '';
  const skills = sanitizeStringArray(req.body?.skills, 20, 60).join(', ');

  if (!role) {
    res.status(400).json({ error: 'Role is required.', code: 'BAD_REQUEST' });
    return;
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Generate targeted interview prep for a student/candidate.\nCompany: ${company || 'Target company'}\nRole: ${role}\nExtracted skills: ${skills || 'Not listed'}\nJob description / notes:\n${description || 'No description provided.'}\n\nReturn exactly 5 likely interview questions (with a concise 1-sentence focus hint for each), 5 to 7 key topics to revise, and 1 concise preparation tip.`,
        system_instruction:
          'Provide practical, role-specific interview preparation without fluff. Mix technical and behavioral questions tailored to the role and description.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    hint: { type: 'string' },
                  },
                  required: ['question', 'hint'],
                },
              },
              topics: { type: 'array', items: { type: 'string' } },
              quickTip: { type: 'string' },
            },
            required: ['questions', 'topics', 'quickTip'],
          },
        },
      })
    );

    const parsed = JSON.parse(cleanJsonText(interaction.output_text));
    res.json({
      source: 'ai',
      questions: Array.isArray(parsed.questions)
        ? parsed.questions
            .filter(
              (q: unknown): q is { question: string; hint: string } =>
                Boolean(q && typeof q === 'object' && typeof (q as Record<string, unknown>).question === 'string')
            )
            .slice(0, 5)
            .map((q: { question: string; hint?: unknown }) => ({
              question: q.question.trim().slice(0, 400),
              hint: typeof q.hint === 'string' ? q.hint.trim().slice(0, 400) : '',
            }))
        : [],
      topics: sanitizeStringArray(parsed.topics, 8, 80),
      quickTip: String(parsed.quickTip || '').trim().slice(0, 400),
    });
  } catch (err) {
    sendAiError(res, err);
  }
});

app.post('/api/ai/resume-match', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI API key is not configured.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const resumeSummary =
    typeof req.body?.resumeSummary === 'string' ? req.body.resumeSummary.slice(0, 6000) : '';
  const jobDescription =
    typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 6000) : '';
  const role = typeof req.body?.role === 'string' ? req.body.role : '';
  const skills = sanitizeStringArray(req.body?.skills, 20, 60).join(', ');

  if (!resumeSummary.trim()) {
    res.status(400).json({ error: 'Add your skills/resume summary in Settings first.', code: 'BAD_REQUEST' });
    return;
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL_NAME,
        input: `Compare the candidate's resume/skills against the job role.\n\nCandidate skills & summary:\n${resumeSummary}\n\nTarget role: ${role}\nListed skills: ${skills}\nJob description:\n${jobDescription || 'Not provided'}\n\nGive an honest integer match score (0-100), matchedSkills, missingSkills, and one concrete 1-sentence suggestion to improve fit.`,
        system_instruction: 'Be realistic and concise in matching skills against job requirements.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'integer' },
              matchedSkills: { type: 'array', items: { type: 'string' } },
              missingSkills: { type: 'array', items: { type: 'string' } },
              suggestion: { type: 'string' },
            },
            required: ['score', 'matchedSkills', 'missingSkills', 'suggestion'],
          },
        },
      })
    );

    const parsed = JSON.parse(cleanJsonText(interaction.output_text));
    res.json({
      source: 'ai',
      score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
      matchedSkills: sanitizeStringArray(parsed.matchedSkills, 12, 60),
      missingSkills: sanitizeStringArray(parsed.missingSkills, 12, 60),
      suggestion: String(parsed.suggestion || '').trim().slice(0, 600),
    });
  } catch (err) {
    sendAiError(res, err);
  }
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-ws-client',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled in middleware mode */'
              );
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders(res, filePath) {
            if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
              res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ApplyTrail server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
