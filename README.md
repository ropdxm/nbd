# Siteflow

Russian is the default language. Choose **Қазақша** in **Настройки → Язык** (on mobile, tap the account icon or **Ещё → Настройки и подключение**). The choice is saved per device and retained after restarting or signing out. Screens, controls, statuses, errors, generated report guidance and export headers support both languages. Entered notes, names and previously saved reports retain their original language. Dates/times use Kazakhstan locales and UTC+5; budgets are in KZT (₸).

The shared catalog is in `shared/messages.ts`. Native preferences use AsyncStorage; web preferences use localStorage. API clients send `Accept-Language: ru` or `kk`; export links also accept `lang=ru|kk`. Unsupported or missing languages default to Russian. AI drafts record their generation language alongside their original input.

A working construction-site control application built from the supplied specification. Native **Android and iPhone app with React Native / Expo**, a desktop React PWA, shared Express API, and persistent SQLite database. Requires **Node.js 24+**.

## Run the Android / iPhone app

```powershell
npm install
npm --prefix mobile install
npm run mobile
```

Open **http://127.0.0.1:4175** for a QR code. Scan it on a phone with Expo Go (SDK 57) on the same Wi-Fi. On guest or campus Wi-Fi that blocks devices reaching each other, run `npm run mobile:tunnel` instead. This starts the native app's Metro server and a LAN-accessible API, using the same data as the web workspace. See [mobile setup, features and signed builds](mobile/README.md). The browser page is a phone launcher; the app itself uses native React Native screens.

## Run the desktop web workspace

```powershell
npm install
npm run dev
```

Open **http://127.0.0.1:4173**. Development starts a seeded Atlas Construction demo automatically. The account menu lets you explore the seven roles. Demo credentials: `director@siteflow.demo` / `Siteflow2026!` (replace `director` with `project_manager`, `foreman`, `procurement`, `operator`, `admin`, or `it`).

Sign out and choose **Create your company workspace** for an empty, isolated company. Add projects, people, and equipment in the app. IT staff, admins and directors can create user accounts and assign project access in Settings. Account creation does not send email; share initial credentials securely.

## Included

- Director overview with project scope, date selection, attendance chart, procurement priorities, and report status.
- Multiple companies and projects; seven roles enforced in the API; explicit project assignments for non-director/admin users.
- Project creation/editing, manual planned/actual progress percentages, automatic risk/completion status.
- Worker registry, server-timed check-in/check-out, working-hour totals.
- Equipment registry, check-in/out sessions, daily work/idle hours, downtime reasons, typed operator acknowledgement.
- Daily report drafts, submission, rejection, correction, and manager approval. Original input and assistant output remain preserved alongside approver and timestamp.
- Procurement requests, quantities, categories, priority, assignee, deadline, comments, list/board views, controlled status transitions.
- Photo upload (JPEG/PNG/WebP, larger originals compressed to at most 1.5 MB for storage), before/during/after stages, report links, protected evidence and SHA-256 fingerprints.
- External HTTP(S) camera/NVR links. Existing camera systems handle their own authentication.
- Real Excel workbooks and PDF reports, including linked uploaded photos in report PDFs.
- Rules-based management briefing and actionable in-app alerts; audit log.
- Company name and brand color; company branding in exports.
- PWA manifest, generated icons, production service worker. Report creation drafts autosave to this browser, scoped to user and selected project.

## Optional AI

Copy `.env.example` to `.env`. To use DeepSeek, set `AI_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`; `DEEPSEEK_MODEL` defaults to `deepseek-flash`. The current local server is configured for DeepSeek. OpenAI remains available with `AI_PROVIDER=openai` and `OPENAI_API_KEY` (`OPENAI_MODEL` defaults to `gpt-4.1-mini`). Use `AI_PROVIDER=local_rules` to choose the free local draft explicitly.

The backend calls the provider's Responses API with structured output, validates the result, and stores the original notes and generated draft. DeepSeek's Responses API is stateless; OpenAI requests use `store: false`. Keys never reach the frontend. When a user presses the report assistant button, the report notes and basic context are sent to the selected provider. No platform record is approved or purchased by AI.

Without a key, **local keyword rules** produce a clearly labeled draft and missing-field prompts. This mode preserves the original writing; it is not a language model. The AI assistant summarizes one daily report at a time for human review. The management briefing is computed from visible workspace records; unrestricted AI Director chat remains a future feature.

## Validation

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

API tests use an in-memory database. Browser tests start their own server at port 3100 using a fresh in-memory database. Screenshots and traces appear under `test-results/` (gitignored).

## Built application

```powershell
npm run build
npm start
```

Production mode disables demo entry and seed data by default. Do not enable `DEMO_MODE` on a public production system. Use a **new DB_PATH** for a real deployment: existing development accounts are not automatically removed when demo mode is disabled.

Environment settings: `PORT`, `HOST` (defaults to loopback), `DB_PATH`, `DEMO_MODE`, `COOKIE_SECURE`, `AI_PROVIDER`, `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`. Behind HTTPS set `COOKIE_SECURE=true`. The PWA service worker is registered only for production builds. App installation requires HTTPS or localhost.

## Current boundaries

This is a runnable MVP foundation, not the complete four-version platform or a production-certified service. SQLite and JSON record payloads make this version self-contained. Production scaling should introduce PostgreSQL migrations and typed relational tables. Private Supabase Storage is integrated for photos; Docker/VPS configuration is included. Hosted provisioning, monitoring and off-site photo backups still need deployment setup.

Full offline queuing/synchronization, offline photos/check-ins, email/Telegram/WhatsApp/push delivery, cryptographic e-signatures, GPS/QR/face verification, procurement document attachments, password recovery and invitation email are not implemented. Browser report drafts require manual saving after reconnection. Report drafts stay on the current device. Uploaded photos use private SQLite storage locally or private Supabase Storage when configured; set a retention policy before real usage.

Warehouse, quantity-based plan vs actual, safety, quality, client/subcontractor portals, financial control, document generation, video analytics, and marketplaces follow the specification's later releases. Company logo upload and full PDF template customization remain future branding work.

Seeded photos are demonstration stock images from Unsplash and are marked as samples. Google Fonts and sample image URLs require internet; UI fonts fall back to system fonts. Production should self-host licensed assets. PDF rendering uses Arial on Windows or DejaVu Sans on Linux when available.

See [architecture and roadmap](docs/architecture.md) for data boundaries, access rules, decisions, and next implementation stages.

## Company and site controls (September 2026)

- Director: company-wide overview. Project managers and foremen: explicitly assigned projects only; project managers cannot create new projects or enumerate employees from unrelated projects.
- Procurement: requests and their status workflow; no workforce, photos, reports or equipment payloads. Spending approval still belongs to a manager.
- Operator: assigned equipment and their linked worker only. The equipment screen is the landing screen. Procurement lands on requests; IT lands on activity.
- IT (`it`): company audit and employee management, including name, project assignments, role and disabling an account. Admin and director accounts are protected from IT; nobody can edit their own access or alter an existing director through this screen. Disabling preserves historical records and revokes sessions. New companies are owned by a director.
- Admin: employee management, company audit, branding, and company module switches for cameras and the report assistant. These switches configure existing functionality; arbitrary new functionality still requires a code change.
- Employee administration is available in Settings in both clients. Equipment account assignments can be edited; reassigning an active shift is rejected.
- Attendance requires a valid image on both check-in and check-out. Native evidence forms immediately launch the camera and do not offer the library. Cancelling capture cannot submit an event. The browser uses a camera-capable file input (desktop browsers may offer a file picker).
- Equipment: arrival → start → pause/resume → stop → departure. Every event requires an image; pauses require a reason. API validation enforces the sequence, server time, immutable evidence, project/asset ownership, and atomic event/session/audit writes. Recorded work and pause durations are separate from the manually submitted daily log. Stop work before departure.
- Evidence is authenticated, stored with actor/time/SHA-256, and omitted from bootstrap image bytes. Existing historical attendance without evidence stays readable. Photos are evidence for human review, not face recognition or proof of capture freshness; a custom API client can upload an existing image.
- Audit screens page through company history in batches of 100. Sign-ins, sign-outs, employee changes, feature changes and operational mutations are recorded; passive screen views are not tracked.
- Equipment exports now use recorded sessions on the web; mobile offers both recorded sessions and manual logs. PDFs have A4 headers, sections, record references and page numbers. Excel includes print setup, repeated headings and separate readable daily-report sheets. Example outputs are under `artifacts/`.

Existing employee project assignments are preserved during the additive database update. Review those assignments in Settings before using real company data; seeded demo users intentionally cover multiple projects. Face recognition, liveness checks and device biometrics are not implemented.

## Photo storage

See [Supabase setup and limits](docs/supabase.md). All uploaded photo copies are at most 1,500,000 bytes. Required/optional labels match shared form validation. The mobile viewer downloads with the session and opens a temporary local file. Existing photo URLs remain stable after migrating to Supabase.

```powershell
npm run supabase:setup
npm run photos:migrate
npm run photos:migrate -- --apply
```

Setup needs `SUPABASE_URL` and a server-only `SUPABASE_SECRET_KEY` in `.env`. Migration additionally needs the existing `DB_PATH`, backs it up before writes, and should run while users are offline. Business records and authentication remain in Express/SQLite.
