import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createPhotoStore, normalizePhoto } from "../server/photo-storage.mjs";

try {
  const store = createPhotoStore({ ...process.env, PHOTO_STORAGE: "supabase" });
  const bucket = await store.ensureBucket();
  const bytes = await sharp({
    create: { width: 4, height: 4, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const photo = await store.put(
    "setup-" + randomUUID(),
    await normalizePhoto("data:image/png;base64," + bytes.toString("base64")),
  );
  try {
    const read = await store.read(photo, photo.storage.path.split("/")[0]);
    if (!read.bytes.equals(bytes))
      throw new Error("Storage round trip failed.");
    const publicResult = await fetch(
      new URL(process.env.SUPABASE_URL).origin +
        "/storage/v1/object/public/" +
        bucket.bucket +
        "/" +
        photo.storage.path,
      { signal: AbortSignal.timeout(30_000) },
    );
    if (publicResult.ok)
      throw new Error("Bucket must not allow public photo downloads.");
    console.log(
      `Verified private bucket ${bucket.bucket}; file limit ${bucket.maxBytes} bytes; upload/download and public access checks passed.`,
    );
  } finally {
    await store.remove(photo);
  }
} catch (error) {
  console.error("Supabase setup failed:", error.message);
  process.exitCode = 1;
}
