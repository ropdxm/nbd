# Test results — 1–2 October 2026

## Completed

**53 current API/native tests passed:** 38 server/storage tests and 15 native tests. Web production build and native TypeScript checks passed after the DeepSeek changes. Seven Chromium browser workflows and Android/iOS JavaScript bundle exports passed before these changes. A new browser run passed 5 of 7 workflows; two timed out during page reload or an API request while Metro was running, so the full browser suite needs another clean run. Client artifacts were scanned against configured server secrets; none were found. The server archive contains source and deployment files, excluding `.env`, databases, runtime logs and dependencies.

| Area | Verified |
| --- | --- |
| Authentication/accounts | Company registration and empty starting workspace; browser cookies; native bearer sessions; session revocation; staff management; disabled accounts; director protection |
| Permissions | Company and assigned-project isolation; restricted procurement records; operators' assigned assets and workers; private photo and export access; audit visibility |
| Forms | Required/optional labels; skipped optional numbers; report text fallback; numeric limits/leading zeros; international phones; occupation/weather presets and custom weather; valid dates; generated project codes |
| Reports | Drafts, DeepSeek and local assistance, preserved source notes, human review, submission, approval, rejection/version checks; PDF and Excel validity/localization; PDF includes linked Supabase-backed photos |
| Procurement | Ordered request states, manager approval, procurement permissions and stale-version checks |
| Attendance/equipment | Required photo evidence; duplicate attendance prevention; operator identity; arrival/start/pause/resume/stop/departure; immutable event timeline; pause reasons; daily hour limits and duplicate logs |
| Photos | Fully decoded image validation; large input compression; 1,500,000-byte stored-file cap; bucket config; immutable uploads; hash checks; compact viewers; authenticated native download to local cache; release on close/navigation; expiry/error/retry handling |
| Failure cases | Storage outage commits no action; failed database/audit writes roll back and clean cloud uploads; invalid equipment transition removes its uncommitted upload; damaged migration evidence is rejected |
| Migration | Preview without writes; upload/read verification before updates; version checks; legacy size metadata handling; idempotence |
| Browser UI | RU/KK setting and persistence; desktop/mobile layout; account/project creation; report review; operator shift workflow; minimal report; occupation/phone validation; large-photo upload and saved-photo rendering |

Storage unit tests emulate the Supabase REST interface. The actual hosted project also passed private-bucket upload/download and public-access checks. Its missing-bucket response uses HTTP 400 with `NoSuchBucket`; the adapter handles this alongside HTTP 404, with a regression test.

The live bucket rejected a 1,500,001-byte upload (`EntityTooLarge`) and a text upload (`InvalidMimeType`). No verification objects were left in storage.

## Automatic photo compression — 2 October

The 1.5 MB limit applies to the saved copy. Mobile and browser clients compress larger originals before upload; the server also compresses larger accepted payloads before storage. The browser no longer rejects an original file over 12 MB before trying local compression. The API's 12 MB request-image limit remains; client uploads are already reduced to at most 1,500,000 bytes. Original files are not modified.

Verification after this change:

- The browser uploaded a roughly **16 MB PNG**, saved it within the storage limit, and reopened the authenticated saved image successfully.
- The server compression regression passed; all **14 native tests** and the web production build passed.
- The photo browser test now waits for the upload response before checking the dialog, and allows 120 seconds for cold startup and large-image processing. Initial runs hit timing limits; the final run passed.

No mobile implementation changed. The existing signed APK already includes progressive photo compression.

## Android APK

`artifacts/siteflow-0.1.0.apk` was built successfully with the local Android release toolchain after the EAS build remained queued. The unused cloud build was canceled.

- Package: `com.siteflow.construction`, version **0.1.0**, version code **1**; Android **7.0+** (minimum SDK 24, target SDK 36).
- Size: **70,498,275 bytes**. SHA-256: `b542c7fe93e25c4ad07a85c5f809c1788a0b0318f4aa5f26f04e60309fd58684`.
- APK signature verification passed and its certificate matches the EAS-managed signing key. ZIP integrity and 16 KB native-library alignment checks passed.
- Embedded Hermes application bytecode and native ARM64, ARMv7, x86 and x86_64 libraries were verified. Expo Go and Metro are not required to load its code.
- Release configuration embeds `https://a01lpki-ropdxm-8081.exp.direct`, requires HTTPS and disables cleartext traffic. The endpoint returned HTTP 200 during final verification.
- All decompressed APK entries were scanned against configured backend secrets and signing passwords; none were present. No environment or private signing files were included.

The API currently runs on this PC behind the development tunnel. Keep `npm run mobile:tunnel` running while using this APK. Deploy the backend and rebuild with its permanent HTTPS URL before customer handover.

## DeepSeek in Expo Go — 2 October

The backend now selects the configured DeepSeek provider and returns a structured daily-report draft with a concise summary for review. A live DeepSeek request using synthetic construction notes returned a distinct Russian summary. No customer notes were sent in that verification. The native draft-review screen shows the summary and provider before a user applies the draft.

The restarted local API and public Expo tunnel both returned `ai: deepseek` from `/api/config`. The tunnel's iOS and Android Expo manifests and launch assets returned HTTP 200 (4,315,755 and 4,322,816 bytes). The iOS asset contained none of the configured backend secrets. The launcher QR contains `exp://a01lpki-ropdxm-8081.exp.direct`. The existing APK was not rebuilt. A physical phone session is still needed to confirm the complete Expo Go flow.

## Existing customer data

The running API was restarted with the photo fixes. Both actual saved images were downloaded from the local server **and through the public Expo tunnel**, decoded as JPEG and checked against their stored SHA-256 hashes:

- Worker attendance evidence: **879,969 bytes**, HTTP 200.
- Site photo: **1,161,717 bytes**, HTTP 200.
- Access without a session: **HTTP 401**.

Only a short-lived internal test session was inserted for these reads; it was removed afterward. Both photos were migrated to private Supabase Storage after creating and verifying a SQLite backup. Their original SHA-256 hashes and bytes were preserved. Cloud reads passed through the restarted local API and public HTTPS tunnel; direct public Supabase reads were denied. Rerunning migration preview found 2 photos, 0 oversized files, and 0 changes remaining. Business records and authentication remain in SQLite.

## Remaining checks

- **Physical Android/iPhone:** camera and library permissions, EXIF orientation, keyboard/scroll behavior, OS cache rendering, slow connections and sharing exports need hardware checks. No Android device was connected during APK verification. Automated native tests use mocked platform APIs; successful packaging does not prove device behavior.
- **Production VPS:** Docker Engine is stopped on this PC, so container runtime, public HTTPS, persistent volumes, storage object backups and restore on the selected VPS remain unverified.
- **External integrations:** a live DeepSeek request with synthetic construction notes returned a distinct, validated Russian report summary. No customer notes were sent in this check. Live camera streams and a physical Expo Go session remain unverified.

Passing these checks establishes the tested behavior. It does not establish that every possible device, network or external service condition is flawless.
