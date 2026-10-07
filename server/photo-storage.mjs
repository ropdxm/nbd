import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_INPUT_BYTES,
} from "../shared/photo-rules.ts";

const storageError = () =>
  Object.assign(
    new Error(
      "Photo storage is unavailable. Your action was not saved; please try again.",
    ),
    { status: 503 },
  );
export async function normalizePhoto(dataUrl) {
  const match =
    /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      dataUrl || "",
    );
  if (!match)
    throw Object.assign(new Error("Upload a JPEG, PNG, or WebP image."), {
      status: 400,
    });
  let bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_PHOTO_INPUT_BYTES)
    throw Object.assign(
      new Error(
        "Choose a photo smaller than 12 MB. It will be compressed to 1.5 MB.",
      ),
      { status: 413 },
    );
  let meta;
  try {
    meta = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages || 1) > 1)
      throw new Error();
    // Decode the entire image, so truncated payloads cannot be accepted as evidence.
    await sharp(bytes, { limitInputPixels: 40_000_000 }).stats();
  } catch {
    throw Object.assign(new Error("The image could not be read."), {
      status: 400,
    });
  }
  let mime = "image/" + meta.format;
  if (bytes.length > MAX_PHOTO_BYTES) {
    const original = bytes;
    for (const size of [2400, 2000, 1600, 1200, 800]) {
      bytes = await sharp(original, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({
          width: size,
          height: size,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 78, mozjpeg: true })
        .toBuffer();
      if (bytes.length <= MAX_PHOTO_BYTES) break;
    }
    mime = "image/jpeg";
  }
  if (bytes.length > MAX_PHOTO_BYTES)
    throw Object.assign(
      new Error(
        "Photo could not be reduced to 1.5 MB. Choose a smaller image.",
      ),
      { status: 413 },
    );
  return {
    bytes,
    mime,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function createPhotoStore(env = process.env, fetcher = fetch) {
  const provider =
    env.PHOTO_STORAGE || (env.SUPABASE_URL ? "supabase" : "database");
  if (!["database", "supabase"].includes(provider))
    throw new Error("PHOTO_STORAGE must be database or supabase.");
  const bucket = env.SUPABASE_STORAGE_BUCKET || "siteflow-photos";
  let endpoint, key;
  if (provider === "supabase") {
    if (!env.SUPABASE_URL)
      throw new Error(
        "Set SUPABASE_URL and SUPABASE_SECRET_KEY in the server .env.",
      );
    endpoint = new URL(env.SUPABASE_URL);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password ||
      endpoint.pathname !== "/" ||
      endpoint.search ||
      endpoint.hash
    )
      throw new Error("SUPABASE_URL must be the project's HTTPS origin.");
    key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key || key.startsWith("sb_publishable_"))
      throw new Error("Set a server-only Supabase secret key.");
    if (!/^[a-z0-9-]+$/.test(bucket))
      throw new Error("Invalid Supabase bucket name.");
  }
  const request = async (path, options = {}) => {
    try {
      const response = await fetcher(endpoint.origin + "/storage/v1/" + path, {
        ...options,
        signal: AbortSignal.timeout(30_000),
        headers: {
          apikey: key,
          ...(key.startsWith("sb_secret_")
            ? {}
            : { Authorization: "Bearer " + key }),
          ...options.headers,
        },
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw Object.assign(storageError(), {
          storageStatus: response.status,
          storageCode: detail.code,
        });
      }
      return response;
    } catch (error) {
      if (error.storageStatus) throw error;
      throw storageError();
    }
  };
  const objectPath = (path) => {
    if (!/^[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(jpeg|png|webp)$/.test(path))
      throw storageError();
    return path.split("/").map(encodeURIComponent).join("/");
  };
  return {
    provider,
    bucket,
    async put(companyId, image) {
      if (image.bytes.length > MAX_PHOTO_BYTES)
        throw new Error("Photo exceeds the storage limit.");
      const metadata = {
        mime: image.mime,
        size: image.bytes.length,
        sha256: image.sha256,
      };
      if (provider === "database")
        return { ...metadata, original: image.bytes.toString("base64") };
      if (!/^[a-zA-Z0-9_-]+$/.test(companyId)) throw storageError();
      const path =
        companyId + "/" + randomUUID() + "." + image.mime.split("/")[1];
      await request("object/" + bucket + "/" + objectPath(path), {
        method: "POST",
        body: image.bytes,
        headers: {
          "Content-Type": image.mime,
          "x-upsert": "false",
          "Cache-Control": "private, max-age=0",
        },
      });
      return { ...metadata, storage: { provider: "supabase", bucket, path } };
    },
    async read(photo, companyId) {
      // Old records remain readable while migration is in progress.
      if (photo.original) {
        const bytes = Buffer.from(photo.original, "base64");
        if (
          photo.sha256 &&
          createHash("sha256").update(bytes).digest("hex") !== photo.sha256
        )
          throw storageError();
        return { bytes, mime: photo.mime };
      }
      const location = photo.storage;
      if (
        provider !== "supabase" ||
        location?.provider !== "supabase" ||
        location.bucket !== bucket ||
        !location.path.startsWith(companyId + "/")
      )
        throw Object.assign(new Error("Record not found."), { status: 404 });
      const response = await request(
        "object/" + bucket + "/" + objectPath(location.path),
      );
      const bytes = Buffer.from(await response.arrayBuffer());
      if (
        bytes.length > MAX_PHOTO_BYTES ||
        createHash("sha256").update(bytes).digest("hex") !== photo.sha256
      )
        throw storageError();
      return { bytes, mime: photo.mime };
    },
    async remove(photo) {
      if (photo.storage?.provider === "supabase" && provider === "supabase")
        await request("object/" + bucket, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: [photo.storage.path] }),
        });
    },
    async ensureBucket() {
      if (provider !== "supabase") throw new Error("Configure Supabase first.");
      const headers = { "Content-Type": "application/json" };
      const body = {
        name: bucket,
        public: false,
        file_size_limit: MAX_PHOTO_BYTES,
        allowed_mime_types: ["image/jpeg", "image/png", "image/webp"],
      };
      // Create if missing, then assert private and enforce the same limit on existing buckets.
      try {
        await request("bucket/" + bucket);
      } catch (error) {
        if (
          error.storageStatus !== 404 &&
          !(error.storageStatus === 400 && error.storageCode === "NoSuchBucket")
        )
          throw error;
        await request("bucket", {
          method: "POST",
          headers,
          body: JSON.stringify({ id: bucket, ...body }),
        });
      }
      await request("bucket/" + bucket, {
        method: "PUT",
        headers,
        body: JSON.stringify(body),
      });
      const result = await (await request("bucket/" + bucket)).json();
      if (result.public || Number(result.file_size_limit) !== MAX_PHOTO_BYTES)
        throw new Error("Bucket configuration verification failed.");
      return { bucket, public: false, maxBytes: MAX_PHOTO_BYTES };
    },
  };
}
