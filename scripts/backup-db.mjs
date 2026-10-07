import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { resolve, join } from "node:path";

const source = process.env.DB_PATH;
if (!source) throw new Error("DB_PATH is required.");
const directory = resolve(process.env.BACKUP_DIR || "backups");
const keep = Number(process.env.BACKUP_KEEP || 14);
const interval = Number(process.env.BACKUP_INTERVAL_HOURS || 24);
if (
  !Number.isInteger(keep) ||
  keep < 1 ||
  keep > 365 ||
  !Number.isFinite(interval) ||
  interval < 1
)
  throw new Error("Invalid backup retention or interval.");
async function snapshot() {
  await mkdir(directory, { recursive: true });
  const filename =
    "siteflow-" + new Date().toISOString().replaceAll(":", "-") + ".db";
  const destination = join(directory, filename);
  const partial = destination + ".partial";
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    await backup(db, partial);
    const check = new DatabaseSync(partial, { readOnly: true });
    try {
      if (
        check.prepare("PRAGMA integrity_check").get().integrity_check !== "ok"
      )
        throw new Error("Backup integrity check failed.");
    } finally {
      check.close();
    }
    await rename(partial, destination);
    const previous = (await readdir(directory))
      .filter((name) => /^siteflow-[0-9T.Z-]+\.db$/.test(name))
      .sort()
      .reverse();
    for (const old of previous.slice(keep)) await rm(join(directory, old));
    console.log("Verified SQLite backup:", filename);
  } finally {
    db.close();
  }
}
if (process.argv.includes("--watch")) {
  const run = async () => {
    try {
      await snapshot();
    } catch (error) {
      console.error("Database backup failed:", error.message);
    }
    setTimeout(run, interval * 3600000);
  };
  await run();
} else await snapshot();
