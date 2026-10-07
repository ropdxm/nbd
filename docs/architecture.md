# Architecture and implementation decisions

## Why this stack

The user's clarified requirement is a native app for both Android and iPhone. `mobile/` now contains a React Native / Expo SDK 57 application with native controls, camera/photo library integration, secure session storage and file sharing. The React PWA remains a desktop workspace. Both clients use the same Express API and SQLite data. Vite supplies the desktop frontend; Metro bundles the native app.

SQLite is a deliberate local implementation choice for a previously empty workspace. It supports persistent, runnable workflows without cloud credentials. It is not a claim that the preferred PostgreSQL/S3 deployment has been provisioned. Expo/EAS configurations cover Android and iOS builds; provisioning/signing and store distribution still require the owner's accounts.

## Data model

- `companies`: tenant identity and brand color.
- `users`: tenant, password hash, role, assigned project IDs.
- `sessions`: hashed opaque tokens, user, expiry. Browser sessions use HttpOnly SameSite=Strict cookies. Native login explicitly requests a token using `X-Siteflow-Client: mobile`, stores it in Expo SecureStore, and uses `Authorization: Bearer`. Raw tokens are never returned in ordinary browser login JSON. Invalid explicit bearer credentials do not fall back to cookies; expiry, revocation and data scope are shared.
- `records`: UUID, company, optional project, kind, creator, timestamps, status, version, validated JSON data. Kinds cover projects, workers, equipment, attendance, equipment sessions and logs, daily reports, purchase requests and comments, photos, cameras, and assistant analyses.
- `audit_logs`: actor, tenant, project, record, action, timestamp, contextual details.

Company and user entities intentionally do not require a project. Project records are their own scope root. Child records always inherit a project validated against the current company and user's assignments. JSON payload schemas are enforced by Zod; arbitrary client fields are stripped. Cross-record associations are checked against both tenant and project.

## Access rules

Director/admin can see all company projects. Project managers, foremen, procurement users, and operators see only assigned projects. Managers can manage project data and approve reports and purchase requests. Foremen create reports and purchase requests, register workers, and record attendance. Procurement users advance purchase fulfillment but cannot approve spending. Operators may check only their linked worker identity and log/check equipment assigned to their user ID. Photos are served only after normal session and project authorization.

Project visibility is distinct from role-based actions. This MVP does not expose client or subcontractor roles: their field-level redaction requirements must be implemented and tested before adding them. Do not simply add those role names to the current lists. Budgets are not displayed as a financial-control feature.

## State and evidence

Report: draft → submitted → approved, or submitted → rejected → submitted. Only draft/rejected contents can be edited. Original notes are immutable; assistant analyses remain stored independently. Approval records an authenticated approver and server time. Signature fields are typed acknowledgements, not certified digital signatures.

Purchase: new → accepted → approved → in procurement → purchased → in delivery → delivered → closed. Early rejection is explicit. Role checks govern transitions. Approved quantities and specifications cannot be silently rewritten. Updates require the record version to prevent stale writes.

Worker attendance rejects duplicate active check-ins. Daily equipment logs reject duplicates, require downtime reasons, and cap combined hours at 24. Working/idle hours are manually reported and separate from attendance sessions; they are not telematics measurements.

Photos retain original bytes in SQLite as base64 for this local version, with a SHA-256 digest, author, timestamps, stage and optional report link. This is intentionally limited to 8 MB per photo and should move to private object storage with streamed uploads and thumbnails before scale. No image data is returned in bootstrap JSON. Photo retrieval requires authorization. Only raster formats supported by validation are accepted.

## AI

The report assistant is backend-only. Raw site input is untrusted data. Responses use a strict JSON schema and runtime validation. Missing fields are reported instead of fabricated. API failure never discards the user's original notes. Generated content enters a review draft, never an approval action. Request suggestions require opening and completing a human-reviewed purchase request.

The keyless fallback is explicitly local keyword logic. It does not invent a professional rewrite, a shutdown time, or a causal explanation. Management briefing is a deterministic view of source records, including source project, priority, dates, and logged downtime causes. Full grounded AI Director chat is Version 3 work.

## Runtime and operational boundaries

Browser same-origin API with HttpOnly cookies; native authenticated API with SecureStore-backed bearer tokens; stored token hashes; scrypt password hashes; request schemas; server-owned actor/tenant IDs; browser origin checks on writes; login/registration/AI throttling; upload size/type checks. HTTPS termination and secure cookies must be configured at deployment. Current throttles are per-process and need shared storage in a multi-instance setup.

The development demo is explicit and should only be used locally. Production mode rejects demo entry. Do not reuse a seeded demo DB for real deployment. Provision password recovery, change-password workflows, email verification, invitation lifecycle, strong session/device management, and operational limits before external rollout.

The production service worker only caches the public shell and static assets. It never caches authenticated API or image endpoints. New report drafts autosave in user-scoped browser localStorage; they are not an offline sync queue. The interface indicates offline state, and the user saves after reconnecting. Device retention, expiry and explicit draft management are future work.

Native report text drafts use server/user/project-scoped AsyncStorage keys. This storage is not encrypted; secure storage is reserved for authentication. Native uploads normalize photos to JPEG and resize to at most 2,400 px, so the preserved server original is the uploaded copy, not the phone's full-resolution source. Native authenticated image requests attach bearer headers only to relative API URLs, never external sample images. Export downloads use bearer headers and the OS share sheet, and temporary exports are deleted after sharing.

`npm run mobile` selects a non-virtual LAN IPv4 address, starts a demo API on 4175 and Metro on 8081, and provides a QR launcher. The API remains reachable only while the command is running; this is local testing, not public deployment. `MOBILE_HOST` overrides network selection. Production mobile configuration requires HTTPS. Full offline outbox/sync and native push remain future work.

## Release path

1. Production preparation: PostgreSQL relational migrations and constraints; tenant isolation tests; private object storage; auth lifecycle; monitored hosting; backups and restore exercises; retention controls; transactional audit writes and pagination; procurement attachments; user/asset assignment editing; PDF template refinement.
2. Version 2: warehouse receipt/issue/balance ledger; work quantities and schedule; safety/quality workflows; subcontractor/client access with explicit publishing and field redaction; durable offline outbox with idempotency and conflict resolution; external notification delivery.
3. Version 3: grounded AI chat with source references; provider-specific camera gateways and video analytics; financial controls; reviewed document generation; 1C and BIM integrations.
4. Version 4: supplier and equipment marketplaces, quotation workflow, industry analytics.

The brief says warehouse is important but explicitly puts it in Version 2. The implementation follows that release ordering. Planned modules have not been replaced by fake working screens.

## September 2026 control update

The API now filters both by project and role before bootstrap, evidence reads and exports. Procurement payloads contain projects/requests/comments only, with project budget and manager fields removed. Operators receive assigned equipment/linked workers and their associated sessions/events only. Project manager rosters intersect the manager's project assignments and redact unrelated project IDs. Director/admin/IT remain company-scoped; no role bypasses company isolation.

The additive `users.disabled` migration retains historical references while allowing account removal from active use. Employee changes revoke sessions and are audited transactionally. Existing directors, the caller's own account, and privilege escalation to director/admin by IT/admin are protected. `company_settings` stores admin-controlled camera and report-assistant switches. Registering a company creates its director.

`equipmentSession` now includes state, state_since, working_seconds, idle_seconds and arrival/departure evidence. `equipmentEvent` is the immutable timeline, with session_id, equipment_id, actor, server timestamp, reason and photo fingerprint. Image validation happens before `BEGIN IMMEDIATE`; state is reread and checked inside the transaction. Work time accumulates only in working state, break time only in paused state. Legacy sessions without a state are treated as arrived. Manual daily logs remain independent declarations.

Attendance evidence is embedded in the attendance record and removed from public JSON; original images are served through `/api/evidence/:id/:key` with normal authorization. This does not implement biometric identity verification or image freshness attestation. The native UI takes a new camera image; the API validates image bytes, not the camera hardware. Existing records remain usable without retroactive invented evidence.

`/api/audit` exposes paged company history to director/admin/IT. General bootstrap activity excludes unrelated and company-level actions for site staff. Camera/AI module writes enforce saved feature flags on the API. Operational audit is mutation/authentication history, not a recording of every screen view.
