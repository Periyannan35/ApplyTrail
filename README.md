<div align="center">

<img src="public/icon.svg" alt="ApplyTrail Logo" width="90" height="90" />

# ApplyTrail

**Calm, fast job and internship application tracking — with automatic reminders, resume tracking, smart email parsing, and offline PWA support.**

<p>
  <img src="https://img.shields.io/badge/React-19-2563EB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/Tests-13%20passing-16A34A" alt="13 tests passing" />
  <img src="https://img.shields.io/badge/Audit-0%20vulnerabilities-16A34A" alt="0 vulnerabilities" />
</p>

[Quick Start](#quick-start) · [System Architecture](#system-architecture) · [API Examples](#usage--api-examples) · [Configuration](#configuration) · [Roadmap](#roadmap) · [Author](#author)

</div>

---

<!-- TODO: Replace with a crisp screenshot or GIF of the Dashboard / Pipeline Board
<div align="center">
  <img src="public/screenshots/hero-dashboard.png" alt="ApplyTrail Dashboard and Pipeline Board" width="85%" />
</div>
-->

## Table of Contents

- [Why This Exists](#why-this-exists)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Quick Start](#quick-start)
- [Usage & API Examples](#usage--api-examples)
- [Configuration](#configuration)
- [Verification & Benchmarks](#verification--benchmarks)
- [Deployment](#deployment)
- [Security & Data Handling](#security--data-handling)
- [Project Structure](#project-structure)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Author](#author)
- [License](#license)

---

## Why This Exists

Job-search spreadsheets force students and new-grad candidates to choose between **speed** and **staying organized**—copying rows manually, losing track of which resume earned interviews, and missing follow-ups or online assessments across dozens of portals. **ApplyTrail** replaces fragile spreadsheets with one-line entry (`N` shortcut or `Company - Role`), automatic reminders, a 7-stage Kanban board, per-resume conversion tracking, and smart email/JD parsing that works **even offline or with zero API key configured**.

Created by **Periyannan M** ([periyannanmarch@gmail.com](mailto:periyannanmarch@gmail.com)) and **designed & built by Vaelqir** ([vaelqir.designs@gmail.com](mailto:vaelqir.designs@gmail.com)).

## Key Features

- **Fast Capture & Pipeline Flow:** Add roles in seconds via the one-line quick-add bar (`Company - Role` or `Role at Company`), minimal modal, or `N` shortcut; drag and drop across 7 stages (*Wishlist, Applied, OA / Assessment, Interview, Offer, Rejected, Ghosted*) or filter/sort in table and mobile card views.
- **Instant Undo Toast:** Moving or deleting a job displays a **6-second Undo** action that restores the exact previous status, applied date, timeline, and linked reminders at the original position.
- **Automatic Reminders Engine:** Generates 7-day follow-ups, 1-day-prior deadline/OA/interview alerts, and 14-day stale nudges (excluding unsubmitted *Wishlist* items) with **Done**, **Snooze 1d**, **Snooze 1w**, and **Reopen**—preserving state across syncs and pruning orphaned reminders automatically.
- **Multiple Resume Versions & Tracking:** Save named resumes with separate skill summaries; jobs match against the exact resume used, and renaming a version safely commits on blur/`Enter` with duplicate protection and propagates to linked jobs.
- **Smart Parsing with Resilient Fallback:** Paste single job descriptions or bulk recruiting emails (Greenhouse, Lever, Ashby, Workday) to extract fields, detect status, and flag duplicates. Calls `/api/ai/*` when online with a `25s` timeout, and transparently falls back to the built-in local parser offline or without `AI_API_KEY`.
- **Career Helpers Inside Every Job:** Live + deep skill match score, suggested next action, follow-up/thank-you/intro email drafts with copy button, 5-question interview prep, and an inline status-change timeline.
- **Installable Offline PWA:** Production service worker (`dist/sw.js`), web app manifest, standard/maskable/Apple touch icons, install button (with iOS Safari instructions), and reactive offline banner.
- **Portable & Safe Data Handling:** Formula-safe RFC 4180 CSV export/import, validated JSON workspace backup/restore (with 5 MB upload guard), and `localStorage` persistence partitioned per email behind a swappable `WorkspaceRepository` interface.

## System Architecture

```mermaid
flowchart LR
    Client(["Browser / Installed PWA"]) --> App["React 19 SPA (src/App.tsx)"]
    App --> Views["Lazy Views (Board, Jobs, Calendar, Reminders, AI Import, Settings)"]
    App --> Repo["WorkspaceRepository (src/services/storage.ts)"]
    Repo --> Store[("localStorage (per-email workspace)")]
    App --> SW["Service Worker (dist/sw.js)"]
    SW --> Cache[("Precached Shell, Icons & Fonts")]
    App --> AiClient["aiService.ts (25s timeout + offline check)"]
    AiClient -->|"Online + Server"| Express["Express API (server.ts)"]
    AiClient -->|"Offline / No Key / Timeout"| LocalParser["Local ATS Parser (src/utils/localAi.ts)"]
    Express --> Guard["Origin Check + Rate Limit (30/min/IP)"]
    Guard --> Health["GET /api/health"]
    Guard --> AiRoutes["POST /api/ai/*"]
    Guard --> NotFound["ALL /api/* → 404 JSON"]
    AiRoutes --> Provider["Server-side AI Provider (AI_API_KEY)"]
```

- **State & saves:** Mutations update React state optimistically, reconcile reminders via `syncAutoReminders`, and debounce writes (`200 ms`) to `localStorage`—with immediate flushes on tab hide, unload, or sign-out and toast alerts if storage is full.
- **Production PWA caching:** `vite-plugin-pwa` generates `dist/sw.js` with `navigateFallback: '/index.html'`, `navigateFallbackDenylist: [/^\/api\//]`, precached app bundles/icons, and `CacheFirst` runtime caching for Google Fonts. `devOptions.enabled` is disabled to avoid dev HMR WebSocket conflicts.

## Quick Start

### Prerequisites

- **Node.js 22+** (verified on `v22.24.0` — native TypeScript strip mode supports `node server.ts`)
- **npm** or **Bun** (`bun.lock` included)

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure environment (works without AI_API_KEY via local parser)
cp .env.example .env

# 3. Start Express + Vite dev server on http://localhost:3000
npm run dev
```

No database setup, migration, or manual seeding is required. Signing in with any email initializes a local workspace with sample roles and two default resume versions (clearable anytime from **Dashboard** or **Settings**).

## Usage & API Examples

### Local Utility Usage

```ts
import { parseJobTextLocal } from './src/utils/localAi';
import { safeExternalUrl } from './src/utils/security';

const draft = parseJobTextLocal(
  'Online Assessment — Backend Intern at Shopify\nDeadline: 2026-06-20\nSkills: Go, GraphQL, Docker'
);
const link = safeExternalUrl('https://jobs.shopify.com/backend-intern');
console.log(draft.company, draft.status, draft.deadlineDate, link);
```

### Health Check

```bash
curl http://localhost:3000/api/health
```

```json
{ "ok": true, "aiConfigured": true }
```

### Parse Job Description or Email

```bash
curl -X POST http://localhost:3000/api/ai/parse-job \
  -H "Content-Type: application/json" \
  -d '{"text": "Backend Engineer Intern at Stripe in Seattle. Apply by 2026-06-20. Skills: Go, PostgreSQL."}'
```

<details>
<summary><b>View Sample JSON Response</b></summary>

```json
{
  "source": "ai",
  "data": {
    "company": "Stripe",
    "role": "Backend Engineer Intern",
    "location": "Seattle",
    "deadlineDate": "2026-06-20",
    "appliedDate": "",
    "salary": "",
    "jobLink": "",
    "skills": ["Go", "PostgreSQL"],
    "status": "Applied",
    "notes": ""
  }
}
```
</details>

Other available server endpoints in `server.ts`:

| Method & Path | Purpose | Error Handling |
| :--- | :--- | :--- |
| `GET /api/health` | Server & `aiConfigured` status | `200` JSON |
| `POST /api/ai/parse-job` | Extract single JD or recruiting email | `400`, `403`, `429`, `503`, `504` |
| `POST /api/ai/parse-emails` | Bulk extract multiple emails | `400`, `403`, `429`, `503`, `504` |
| `POST /api/ai/followup-email` | Draft follow-up, thank-you, or intro email | `400`, `403`, `429`, `503`, `504` |
| `POST /api/ai/interview-prep` | 5 targeted questions, topics, and quick tip | `400`, `403`, `429`, `503`, `504` |
| `POST /api/ai/resume-match` | Match score, matched/missing skills, suggestion | `400`, `403`, `429`, `503`, `504` |
| `ALL /api/*` | Catch-all for unknown API routes | `404` `{ "error": "API route not found.", "code": "NOT_FOUND" }` |

## Configuration

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `AI_API_KEY` | No | — | Server-side API key read only in `server.ts` (`GEMINI_API_KEY` is also accepted as a fallback). When unset, all AI features use the built-in local parser. |
| `APP_URL` | No | — | Optional public URL allowlisted by the `/api/ai/*` cross-origin `Origin` check. |
| `PORT` | No | `3000` | HTTP port for Express in dev and production Node.js hosting. |

> Never put private API keys in a `VITE_*` variable—Vite bundles `VITE_*` values into client JavaScript.

## Verification & Benchmarks

Verified commands from `package.json`:

| Command | Check | Latest Verified Result |
| :--- | :--- | :--- |
| `npm test` | `tsx --test tests/*.test.ts` | **13 / 13 passed** (`0` failed, `635ms`) |
| `npm run lint` | `tsc --noEmit` | **PASS** (zero type errors) |
| `npm run build` | `vite build` (SPA + PWA `sw.js`) | **PASS** (generates `dist/sw.js`, `dist/manifest.webmanifest`) |
| `node --check server.ts` | Node.js 22 native TS strip check | **PASS** |
| `bun audit` | Transitive dependency audit (555 packages) | **0 vulnerabilities** (`glob`/`minimatch` patched via `overrides`) |

### Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `N` | Open the **Add Job** modal |
| `/` | Focus the header search input |
| `Escape` | Close active modal or detail drawer |
| `Enter` | Submit Quick Add bar or commit resume version rename |

## Deployment

- **Vercel (static frontend):** Preconfigured in `vercel.json` with `npm run build`, output `dist`, SPA fallback excluding `/api/*` and PWA assets, security headers, and `Cache-Control: public, max-age=0, must-revalidate` for `sw.js` and `manifest.webmanifest`.
- **Netlify (static frontend):** Preconfigured in `netlify.toml` with matching publish directory, rewrites, and cache/security headers.
- **Full-Stack Node.js (Cloud Run, Render, Railway, Fly.io):** Build with `npm run build`, run `NODE_ENV=production node server.ts` (Node 22+), and set `AI_API_KEY` and `APP_URL` in your host environment.

## Security & Data Handling

- **Local-first storage:** Workspaces live in browser `localStorage` under `applytrail_workspace_<email>`. Email sign-in is local workspace scoping (not remote password/OAuth auth).
- **Input & output safety:** URLs are restricted to `http:` / `https:` (`safeExternalUrl`, 2048-char cap); CSV exports neutralize leading formula prefixes (even after leading spaces); backup imports and hydration validate every field; server AI responses validate calendar dates, URLs, and array item types/lengths.
- **HTTP hardening:** `server.ts` disables `x-powered-by`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`, enforces same-host/`APP_URL` `Origin` checks (`403`), rate-limits `/api/ai/*` to `30 req/min/IP` (in-memory, per-process), applies a `25s` upstream timeout (`504`), and returns `404` JSON for unknown `/api/*` routes.

## Project Structure

| Path | Responsibility |
| :--- | :--- |
| `server.ts` | Express server, Vite dev middleware (HMR WS disabled), `/api/health`, rate-limited `/api/ai/*` endpoints, and `404` JSON catch-all |
| `vite.config.ts` | Vite 8, React, Tailwind v4, and `vite-plugin-pwa` build configuration |
| `index.html` | Entry point with meta tags, PWA links, favicon, and fonts |
| `public/` | App SVG icon, `192`/`512`/maskable PNG icons, and `apple-touch-icon.png` |
| `src/App.tsx` | Workspace state, History API routing, shortcuts, Undo toast, debounced persistence, and import guards |
| `src/services/` | `storage.ts` (`WorkspaceRepository`, `localStorage`, JSON backup/restore) and `aiService.ts` (timeout + offline fallback) |
| `src/utils/` | `localAi.ts`, `reminders.ts`, `resumes.ts`, `csv.ts`, `dates.ts`, `security.ts`, `seedData.ts` |
| `src/hooks/` | `usePWAInstall.ts` and `useOnlineStatus.ts` |
| `src/components/` | Views (`DashboardView`, `BoardView`, `JobsTableView`, `CalendarView`, `RemindersView`, `AiImportView`, `SettingsView`, `SignInScreen`) and shared UI (`AppShell`, `AddJobModal`, `JobDetailDrawer`, `QuickAddBar`, `PWAInstallButton`, `OfflineIndicator`, `ErrorBoundary`) |
| `tests/applytrail.test.ts` | Unit & regression tests using Node's built-in test runner |
| `vercel.json`, `netlify.toml` | Deployment rewrites, security headers, and PWA service worker cache headers |

## Roadmap

- [x] 7-stage Kanban board, filterable table, mobile cards, calendar, and auto reminders (`v1.0`)
- [x] Installable offline PWA with Workbox precaching and local ATS email/JD parser (`v1.0`)
- [x] Multiple resume versions with per-version match % and response rates (`v1.0`)
- [x] Undo toast after moving or deleting jobs (`v1.0`)
- [x] End-to-end security hardening, 13 regression tests, and zero dependency advisories (`v1.0`)
- [ ] Optional cloud sync and OAuth accounts (pluggable `WorkspaceRepository`)
- [ ] Interview rounds & recruiter contact log
- [ ] `.ics` calendar export for deadlines and interviews

## Contributing

Contributions are welcome. Before opening a pull request:

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Run all checks (`npm run lint && npm test && npm run build`).
3. Follow [Conventional Commits](https://conventionalcommits.org) for commit messages.
4. Open a Pull Request describing the problem solved and verification performed.

## Author

- **Periyannan M** — [GitHub](https://github.com/Periyannan35) · [LinkedIn](https://www.linkedin.com/in/periy35) · [Email](mailto:periyannanmarch@gmail.com)
- **Designed & built by Vaelqir** — [vaelqir.designs@gmail.com](mailto:vaelqir.designs@gmail.com)

## License

No `LICENSE` file is currently included in this repository. Add a `LICENSE` file (for example, MIT) before distributing publicly.
