# Supabase photo storage for Siteflow

## What is connected

Supabase Storage holds uploaded photos: site photos, worker arrival/departure evidence, and equipment event evidence. Each file is at most **1,500,000 bytes (1.5 decimal MB)**. Photo metadata, ownership, hashes and company/project permissions stay in the existing Express/SQLite backend. Mobile and web use the same authenticated `/api/photos` and `/api/evidence` routes. PDF reports also load their linked photos through the storage adapter.

Users can select larger originals: the app automatically compresses them before upload, preserving the original file. The 1.5 MB cap applies to the stored copy. Browser compression also handles originals over 12 MB; the API's separate request-image limit is applied after client compression.

This change does not migrate business records or passwords to Supabase Postgres/Auth. The Express server still needs a host and a persistent database volume; Supabase does not run this Express application. See [VPS deployment](deployment.md).

## Connect your project

The local customer server was connected on 1 October 2026. `PHOTO_STORAGE=supabase` is active, the private `siteflow-photos` bucket passed upload/download and public-access verification, and both existing images were migrated with a verified SQLite backup. Their bytes and hashes were preserved. Existing authenticated image routes passed through the local API and the public Expo tunnel. Business records and authentication still use SQLite. Server credentials must also be supplied when deploying the backend on your VPS.

1. Sign in at [Supabase Dashboard](https://supabase.com/dashboard) and create a project named `siteflow`. Choose a region suited to your users; keep the generated database password in your password manager. Start on Free for testing, or choose a paid plan yourself for production.
2. Copy the project URL from **Connect**, and create/copy a **secret** key from **Settings → API Keys**. Paste them into the existing server `.env`, keeping other settings:

   ```dotenv
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_your_server_key
   SUPABASE_STORAGE_BUCKET=siteflow-photos
   PHOTO_STORAGE=supabase
   ```

   Never prefix the secret with `VITE_` or `EXPO_PUBLIC_`. The mobile app only needs the Siteflow server URL. A Supabase publishable key cannot perform this setup.

3. Run `npm run supabase:setup`. It creates/updates the private bucket, enforces the exact byte limit and JPEG/PNG/WebP formats, uploads a small test image, verifies its bytes, verifies public downloads are denied, and removes the test image. A failed verification exits with an error; do not deploy until it passes.
4. Stop the Siteflow API before migrating existing photos. Set `DB_PATH` in `.env` to your existing database (local customer development: `data/client-local.db`; deployed Docker: `/data/siteflow.db`). Preview with `npm run photos:migrate`, then apply with `npm run photos:migrate -- --apply`. The script creates and verifies a SQLite backup first, uploads/verifies each image, removes inline bytes from the record only after verification, preserves small images exactly, and compresses oversized old images with their previous hash recorded. It is safe to rerun after interruption. Existing image routes remain stable.
5. Restart the server, reopen the app, upload a photo, then open it from another device using the same company account. For Docker, run setup/migration inside the app container using the same environment and persistent volume: `docker compose exec app node scripts/setup-supabase.mjs` and `docker compose exec app node scripts/migrate-photos.mjs --apply` (schedule migration with other users offline).

## Privacy and failure behavior

- Bucket is private. Create no `anon`/`authenticated` read/write Storage policies for this bucket; the backend secret key is the only storage caller. Siteflow checks its session, company, project and role before accessing a photo. Use a dedicated project to avoid existing broad Storage policies.
- Paths contain company ID and a random UUID. Uploads never overwrite evidence. The server verifies hashes on cloud reads. Bootstrap JSON excludes image bytes and storage paths.
- Clients resize/compress before sending; the server fully decodes and enforces the byte limit again; the bucket enforces it a third time. Incoming web/API files can be up to 12 MB and 40 million pixels. An accepted stored image is always at most 1.5 MB.
- Storage failures do not silently fall back to SQLite. The action fails visibly without a committed record. Failed database writes clean up newly uploaded objects; if cleanup also fails, the server logs a generic message and an orphan may need removal. Cloud storage and SQLite cannot share one transaction.
- Mobile downloads use the session in JavaScript, then show a temporary local file. Closing/swapping the viewer removes that file. A crash can leave OS cache files until the system clears them. Capture is photo evidence, not face recognition or verified liveness.
- Without Supabase configuration, local development uses private inline SQLite photos. This remains functional while project access is being set up. Production Compose requires Supabase credentials.

## Limits and costs, checked 1 October 2026

| Plan | Photo storage | Database | Outgoing traffic/month | Other limits |
| --- | --- | --- | --- | --- |
| Free | 1 GB | 500 MB | 5 GB uncached + 5 GB cached | 2 active projects; pauses after a week of inactivity; no automatic database backups; no image transformations |
| Pro, from $25/month | 100 GB included | 8 GB included | 250 GB uncached + 250 GB cached | Usage above allowances costs extra; 7 days of database backups |

At the maximum size, 1 GB holds roughly 660 photos. Real counts depend on actual compression; at 100 photos/day the Free storage allowance lasts roughly 6–7 days at that size. Downloading the same image repeatedly uses traffic allowance. This private server flow should be budgeted as uncached egress. The plan's global upload limit (Free: 50 MB) is separate from our stricter 1.5 MB bucket limit.

Sources: [pricing](https://supabase.com/pricing), [bucket restrictions](https://supabase.com/docs/guides/storage/buckets/creating-buckets), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), [current API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## Backups

Supabase database backups **do not back up Storage object bytes**. Existing SQLite backups preserve business records and references once photos move to the cloud, but cannot restore missing cloud photos. Keep the pre-migration backup, and arrange a separate off-site copy of Storage objects and test restores before client handover. Avoid deleting evidence that is still referenced by records or historical backups. See [Supabase backup limitations](https://supabase.com/docs/guides/platform/backups).

## Verification

Run `npm test`, `npm --prefix mobile test`, `npm run build`, `npm run mobile:check`, `npm run test:e2e`, and `npm run mobile:export`. Automated storage tests simulate the Supabase REST contract; `npm run supabase:setup` verifies the actual hosted project after credentials are supplied. Automated tests cannot replace camera, permissions, keyboard and photo rendering checks on real Android/iPhone devices.
