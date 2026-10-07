import { DatabaseSync, backup } from "node:sqlite";
import { mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createPhotoStore, normalizePhoto } from "../server/photo-storage.mjs";
import { MAX_PHOTO_BYTES, base64Bytes } from "../shared/photo-rules.ts";

export async function migratePhotos(db, store, apply = false) {
  const rows = db
    .prepare(
      "SELECT id,company_id,kind,version,data FROM records WHERE kind IN ('photo','attendance','equipmentSession','equipmentEvent')",
    )
    .all();
  const stats = { records: 0, photos: 0, oversized: 0, changed: 0 };
  const uploaded = new Map();
  for (const row of rows) {
    const data = JSON.parse(row.data);
    const keys =
      row.kind === "photo"
        ? [null]
        : ["check_in_evidence", "check_out_evidence", "evidence"];
    let changed = false;
    const newUploads = [];
    try {
      for (const key of keys) {
        const photo = key === null ? data : data[key];
        if (!photo?.original && !photo?.storage) continue;
        stats.photos++;
        const size = photo.original
          ? base64Bytes(photo.original)
          : Number(photo.size);
        if (size > MAX_PHOTO_BYTES) stats.oversized++;
        const needsMove = !!photo.original && store.provider === "supabase";
        if (!needsMove && size <= MAX_PHOTO_BYTES) continue;
        changed = true;
        if (!apply) continue;
        const dedup = row.company_id + ":" + photo.sha256;
        let stored = uploaded.get(dedup);
        if (!stored) {
          const input = await store.read(photo, row.company_id);
          const normalized = await normalizePhoto(
            `data:${input.mime};base64,${input.bytes.toString("base64")}`,
          );
          stored = await store.put(row.company_id, normalized);
          newUploads.push(stored);
          const check = await store.read(stored, row.company_id);
          if (!check.bytes.equals(normalized.bytes))
            throw new Error("Migrated photo verification failed.");
          uploaded.set(dedup, stored);
        }
        const previousHash = photo.sha256;
        delete photo.original;
        delete photo.storage;
        Object.assign(photo, stored, {
          storage_migrated_at: new Date().toISOString(),
          ...(previousHash !== stored.sha256
            ? { previous_sha256: previousHash }
            : {}),
        });
      }
      stats.records++;
      if (changed) {
        if (apply) {
          const result = db
            .prepare(
              "UPDATE records SET data=?,version=version+1 WHERE id=? AND version=?",
            )
            .run(JSON.stringify(data), row.id, row.version);
          if (result.changes !== 1)
            throw new Error(
              "A record changed during migration. Stop the server and retry.",
            );
        }
        stats.changed++;
      }
    } catch (error) {
      for (const photo of newUploads) await store.remove(photo).catch(() => {});
      throw error;
    }
  }
  return stats;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (!process.env.DB_PATH)
    throw new Error("Set DB_PATH to the existing customer database.");
  const apply = process.argv.includes("--apply");
  const store = createPhotoStore();
  const db = new DatabaseSync(process.env.DB_PATH, { readOnly: !apply });
  try {
    if (apply) {
      const destination = resolve(
        process.env.BACKUP_DIR || "backups",
        `before-photo-migration-${Date.now()}.db`,
      );
      await mkdir(dirname(destination), { recursive: true });
      await backup(db, destination);
      const check = new DatabaseSync(destination, { readOnly: true });
      try {
        if (
          check.prepare("PRAGMA integrity_check").get().integrity_check !== "ok"
        )
          throw new Error("Backup verification failed.");
      } finally {
        check.close();
      }
      console.log("Verified backup:", destination);
      if (store.provider === "supabase") await store.ensureBucket();
    }
    console.log(
      apply ? "Migration verified:" : "Preview (no writes):",
      await migratePhotos(db, store, apply),
    );
  } finally {
    db.close();
  }
}
