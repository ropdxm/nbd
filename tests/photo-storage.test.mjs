import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import sharp from "sharp";
import { createPhotoStore, normalizePhoto } from "../server/photo-storage.mjs";
import { createApp } from "../server/app.mjs";
import { openDatabase } from "../server/db.mjs";
import { migratePhotos } from "../scripts/migrate-photos.mjs";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_INPUT_BYTES,
} from "../shared/photo-rules.ts";
import { prepareForm, isRequiredField } from "../shared/form-rules.ts";

function cloud(missingStatus = 404) {
  const objects = new Map();
  const requests = [];
  let bucket;
  const fetcher = async (url, options = {}) => {
    const path = new URL(url).pathname.replace("/storage/v1/", "");
    const method = options.method || "GET";
    requests.push({ path, method, headers: options.headers });
    if (path === "bucket" && method === "POST") {
      bucket = JSON.parse(options.body);
      return Response.json(bucket);
    }
    if (path === "bucket/siteflow-photos") {
      if (!bucket)
        return Response.json(
          { statusCode: "404", code: "NoSuchBucket", error: "Bucket not found" },
          { status: missingStatus },
        );
      if (method === "PUT") bucket = { ...bucket, ...JSON.parse(options.body) };
      return Response.json(bucket);
    }
    if (path === "object/siteflow-photos" && method === "DELETE") {
      for (const prefix of JSON.parse(options.body).prefixes)
        objects.delete(prefix);
      return Response.json([]);
    }
    const key = path.replace("object/siteflow-photos/", "");
    if (method === "POST") {
      assert.equal(options.headers["x-upsert"], "false");
      assert.ok(options.body.length <= MAX_PHOTO_BYTES);
      objects.set(key, Buffer.from(options.body));
      return Response.json({ Key: key });
    }
    return objects.has(key)
      ? new Response(objects.get(key), {
          headers: { "Content-Type": "image/png" },
        })
      : new Response(null, { status: 404 });
  };
  return {
    store: createPhotoStore(
      {
        PHOTO_STORAGE: "supabase",
        SUPABASE_URL: "https://test.supabase.co",
        SUPABASE_SECRET_KEY: "sb_secret_fixture",
      },
      fetcher,
    ),
    objects,
    requests,
  };
}
const tiny = async () => {
  const bytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  return { bytes, url: "data:image/png;base64," + bytes.toString("base64") };
};

test("every required marker agrees with validation, optional numbers and report text can be skipped", () => {
  const project = {
    name: "A",
    location: "B",
    manager: "C",
    end_date: "2027-01-01",
  };
  assert.deepEqual(prepareForm("project", project), {
    ...project,
    progress: 0,
    planned: 0,
    budget: 0,
  });
  for (const key of ["name", "location", "manager", "end_date"]) {
    assert.ok(isRequiredField("project", key));
    assert.throws(
      () => prepareForm("project", { ...project, [key]: "" }),
      (error) => error.field === key,
    );
  }
  const report = prepareForm("report", {
    project_id: "p1",
    title: "R",
    date: "2027-01-01",
    zone: "A",
    raw_text: "Notes",
    signature: "A",
  });
  assert.equal(report.completed, "Notes");
  assert.equal(report.workers, 0);
  assert.equal(isRequiredField("worker", "phone"), false);
  assert.equal(isRequiredField("worker", "trade"), true);
  assert.equal(
    isRequiredField("equipmentCheck", "reason", { action: "pause" }),
    true,
  );
  assert.equal(
    isRequiredField("equipmentCheck", "reason", { action: "start" }),
    false,
  );
  assert.equal(
    isRequiredField("equipmentLog", "reason", { idle_hours: "0" }),
    false,
  );
  assert.throws(
    () =>
      prepareForm("request", {
        project_id: "p1",
        title: "A",
        category: "material",
        priority: "normal",
        unit: "m",
        deadline: "2027-01-01",
        responsible: "C",
        quantity: "",
      }),
    (error) => error.field === "quantity",
  );
});

test("small images retain exact bytes; large valid images are decoded and reduced below 1,500,000 bytes", async () => {
  const input = await tiny();
  const small = await normalizePhoto(input.url);
  assert.ok(input.bytes.equals(small.bytes));
  const raw = randomBytes(1600 * 1600 * 3);
  const large = await sharp(raw, {
    raw: { width: 1600, height: 1600, channels: 3 },
  })
    .png()
    .toBuffer();
  assert.ok(large.length > MAX_PHOTO_BYTES);
  const result = await normalizePhoto(
    "data:image/png;base64," + large.toString("base64"),
  );
  assert.ok(result.size <= MAX_PHOTO_BYTES);
  assert.equal(result.mime, "image/jpeg");
  assert.equal((await sharp(result.bytes).metadata()).format, "jpeg");
});

test("corrupt, excessive input and excessive pixel dimensions are rejected", async () => {
  for (const value of [
    "",
    "data:text/html;base64,AAAA",
    "data:image/jpeg;base64,YWJj",
    "data:image/png;base64,!",
  ])
    await assert.rejects(normalizePhoto(value), { status: 400 });
  const huge = Buffer.alloc(MAX_PHOTO_INPUT_BYTES + 1).toString("base64");
  await assert.rejects(normalizePhoto("data:image/jpeg;base64," + huge), {
    status: 413,
  });
  const oversizedPixels = await sharp({
    create: { width: 6400, height: 6400, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    normalizePhoto(
      "data:image/png;base64," + oversizedPixels.toString("base64"),
    ),
    { status: 400 },
  );
});

test("Supabase bucket is private with exact byte limit; objects are immutable, checked and isolated", async () => {
  const { store, objects, requests } = cloud();
  assert.deepEqual(await store.ensureBucket(), {
    bucket: "siteflow-photos",
    public: false,
    maxBytes: MAX_PHOTO_BYTES,
  });
  const input = await tiny();
  const photo = await store.put("company-a", await normalizePhoto(input.url));
  assert.equal(photo.original, undefined);
  assert.ok((await store.read(photo, "company-a")).bytes.equals(input.bytes));
  assert.ok(
    requests.every(
      (request) =>
        request.headers.apikey === "sb_secret_fixture" &&
        !request.headers.Authorization,
    ),
  );
  await assert.rejects(store.read(photo, "company-b"), { status: 404 });
  objects.set(photo.storage.path, Buffer.from("corrupt"));
  await assert.rejects(store.read(photo, "company-a"), { status: 503 });
  await store.remove(photo);
  assert.equal(objects.size, 0);
});

test("Supabase HTTP 400 NoSuchBucket creates the missing bucket", async () => {
  const { store, requests } = cloud(400);
  assert.equal((await store.ensureBucket()).maxBytes, MAX_PHOTO_BYTES);
  assert.equal(
    requests.filter(({ path, method }) => path === "bucket" && method === "POST").length,
    1,
  );
});

test("missing or public-only config fails; unavailable cloud never silently stores photos in SQLite", async () => {
  for (const env of [
    { PHOTO_STORAGE: "supabase" },
    {
      SUPABASE_URL: "http://test.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_test",
    },
    {
      SUPABASE_URL: "https://test.supabase.co",
      SUPABASE_SECRET_KEY: "sb_publishable_test",
    },
  ])
    assert.throws(() => createPhotoStore(env));
  let requests = 0;
  const store = createPhotoStore(
    {
      PHOTO_STORAGE: "supabase",
      SUPABASE_URL: "https://test.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_test",
    },
    async () => {
      requests++;
      return new Response(null, { status: 401 });
    },
  );
  await assert.rejects(store.ensureBucket(), { status: 503 });
  assert.equal(
    requests,
    1,
    "authentication error must not attempt to create a bucket",
  );
  await assert.rejects(
    store.put("company", await normalizePhoto((await tiny()).url)),
    { status: 503 },
  );
});

async function withApp(store, run) {
  const db = openDatabase(":memory:");
  const server = createApp({ db, photoStore: store }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  const loginAs = async (role) => fetch(base + "/auth/demo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Siteflow-Client": "mobile",
    },
    body: JSON.stringify({ role }),
  });
  const login = await loginAs("director");
  const { session_token: token } = await login.json();
  const call = (path, method = "GET", body, auth = token) =>
    fetch(base + path, {
      method,
      headers: {
        ...(auth ? { Authorization: "Bearer " + auth } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  try {
    await run({ db, call, token, loginAs });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

test("cloud photos and all evidence remain readable privately; PDF includes cloud photos", async () => {
  const { store, objects } = cloud();
  await store.ensureBucket();
  await withApp(store, async ({ db, call, token, loginAs }) => {
    const image = await tiny();
    const foremanToken = (await (await loginAs("foreman")).json()).session_token;
    const report = await (
      await call("/records/report", "POST", {
        project_id: "p1",
        data: {
          title: "Cloud",
          date: "2027-01-01",
          zone: "A",
          raw_text: "Notes",
          completed: "Notes",
          workers: 1,
          signature: "A",
        },
      }, foremanToken)
    ).json();
    const uploaded = await call("/records/photo", "POST", {
      project_id: "p1",
      data: {
        caption: "Cloud image",
        stage: "during",
        report_id: report.id,
        data_url: image.url,
      },
    });
    assert.equal(uploaded.status, 201);
    const photo = await uploaded.json();
    assert.equal(photo.data.storage, undefined);
    assert.equal(photo.data.original, undefined);
    assert.ok(
      JSON.parse(
        db.prepare("SELECT data FROM records WHERE id=?").get(photo.id).data,
      ).storage,
    );
    const read = await call("/photos/" + photo.id);
    assert.equal(read.status, 200);
    assert.equal(read.headers.get("cache-control"), "private, no-store");
    assert.ok(Buffer.from(await read.arrayBuffer()).equals(image.bytes));
    assert.equal(
      (await call("/photos/" + photo.id, "GET", undefined, "")).status,
      401,
    );
    const attendanceResponse = await call("/attendance", "POST", {
      worker_id: "w15",
      action: "check_in",
      data_url: image.url,
    });
    assert.equal(attendanceResponse.status, 201);
    const attendance = await attendanceResponse.json();
    assert.equal(
      (await call("/evidence/" + attendance.id + "/check_in_evidence")).status,
      200,
    );
    assert.equal(
      (await call("/evidence/" + attendance.id + "/original")).status,
      404,
    );
    const equipmentResponse = await call("/equipment/e0/check", "POST", {
      action: "check_in",
      signature: "A",
      data_url: image.url,
    });
    assert.equal(equipmentResponse.status, 201);
    const equipment = await equipmentResponse.json();
    assert.equal(
      (await call("/evidence/" + equipment.id + "/check_in_evidence")).status,
      200,
    );
    const pdf = await call("/export/pdf?kind=report&id=" + report.id);
    assert.equal(pdf.status, 200);
    const pdfBytes = Buffer.from(await pdf.arrayBuffer());
    assert.ok(pdfBytes.toString("latin1").includes("/Subtype /Image"));
    const bootstrap = JSON.stringify(await (await call("/bootstrap")).json());
    assert.ok(
      !bootstrap.includes('"storage"') &&
        !bootstrap.includes(image.bytes.toString("base64")),
    );
    const before = objects.size;
    assert.equal(
      (
        await call("/equipment/e0/check", "POST", {
          action: "resume",
          signature: "A",
          data_url: image.url,
        })
      ).status,
      409,
    );
    assert.equal(
      objects.size,
      before,
      "invalid transition must clean the uncommitted upload",
    );
    await call("/auth/logout", "POST", {});
    assert.equal(
      (await call("/photos/" + photo.id, "GET", undefined, token)).status,
      401,
    );
  });
});

test("storage outage leaves photo, attendance, equipment and audit records unchanged", async () => {
  const store = {
    provider: "supabase",
    put: async () => {
      throw Object.assign(new Error("Storage unavailable"), { status: 503 });
    },
    remove: async () => {},
  };
  await withApp(store, async ({ db, call }) => {
    const image = await tiny();
    const count = () => [
      db.prepare("SELECT count(*) n FROM records").get().n,
      db.prepare("SELECT count(*) n FROM audit_logs").get().n,
    ];
    const before = count();
    for (const [path, body] of [
      [
        "/records/photo",
        {
          project_id: "p1",
          data: {
            caption: "Unavailable",
            stage: "during",
            data_url: image.url,
          },
        },
      ],
      [
        "/attendance",
        { worker_id: "w15", action: "check_in", data_url: image.url },
      ],
      [
        "/equipment/e0/check",
        { action: "check_in", signature: "A", data_url: image.url },
      ],
    ]) {
      assert.equal((await call(path, "POST", body)).status, 503);
      assert.deepEqual(count(), before);
    }
  });
});

test("migration is safe to preview, verifies before changing records and is idempotent", async () => {
  const { store, objects } = cloud();
  await store.ensureBucket();
  const db = openDatabase(":memory:");
  const image = await normalizePhoto((await tiny()).url);
  const old = await createPhotoStore({ PHOTO_STORAGE: "database" }).put(
    "company-atlas",
    image,
  );
  db.prepare("UPDATE records SET data=? WHERE id='ph0'").run(
    JSON.stringify({
      ...old,
      caption: "Existing",
      stage: "during",
      url: "/api/photos/ph0",
    }),
  );
  const version = db
    .prepare("SELECT version FROM records WHERE id='ph0'")
    .get().version;
  try {
    const preview = await migratePhotos(db, store);
    assert.equal(preview.changed, 1);
    assert.equal(objects.size, 0);
    const result = await migratePhotos(db, store, true);
    assert.equal(result.changed, 1);
    const row = db
      .prepare("SELECT data,version FROM records WHERE id='ph0'")
      .get();
    const data = JSON.parse(row.data);
    assert.equal(row.version, version + 1);
    assert.equal(data.original, undefined);
    assert.equal(data.sha256, image.sha256);
    assert.ok(
      (await store.read(data, "company-atlas")).bytes.equals(image.bytes),
    );
    assert.equal((await migratePhotos(db, store, true)).changed, 0);
    assert.equal(objects.size, 1);
  } finally {
    db.close();
  }
});

test("database or audit failure rolls back the action and cleans its uploaded cloud photo", async () => {
  const { store, objects } = cloud();
  await store.ensureBucket();
  await withApp(store, async ({ db, call }) => {
    const image = await tiny();
    const count = () => [
      db.prepare("SELECT count(*) n FROM records").get().n,
      db.prepare("SELECT count(*) n FROM audit_logs").get().n,
    ];
    const before = count();
    const cases = [
      [
        "records",
        "NEW.kind='photo'",
        "/records/photo",
        {
          project_id: "p1",
          data: {
            caption: "Failed write",
            stage: "during",
            data_url: image.url,
          },
        },
      ],
      [
        "records",
        "NEW.kind='equipmentEvent'",
        "/equipment/e0/check",
        { action: "check_in", signature: "A", data_url: image.url },
      ],
      [
        "audit_logs",
        "NEW.action='Worker checked in'",
        "/attendance",
        { worker_id: "w15", action: "check_in", data_url: image.url },
      ],
    ];
    for (const [table, condition, path, body] of cases) {
      db.exec(
        `CREATE TRIGGER fail_fixture BEFORE INSERT ON ${table} WHEN ${condition} BEGIN SELECT RAISE(ABORT,'Fixture failure'); END;`,
      );
      try {
        assert.equal((await call(path, "POST", body)).status, 500);
      } finally {
        db.exec("DROP TRIGGER fail_fixture");
      }
      assert.deepEqual(count(), before);
      assert.equal(objects.size, 0);
    }
  });
});

test("legacy photos without size metadata remain unchanged locally and migration rejects damaged evidence", async () => {
  const db = openDatabase(":memory:");
  const image = await normalizePhoto((await tiny()).url);
  const local = createPhotoStore({ PHOTO_STORAGE: "database" });
  const photo = await local.put("company-atlas", image);
  delete photo.size;
  db.prepare("UPDATE records SET data=? WHERE id='ph0'").run(
    JSON.stringify(photo),
  );
  try {
    assert.equal((await migratePhotos(db, local)).changed, 0);
    const { store } = cloud();
    await store.ensureBucket();
    assert.equal((await migratePhotos(db, store)).changed, 1);
    db.prepare("UPDATE records SET data=? WHERE id='ph0'").run(
      JSON.stringify({ ...photo, sha256: "damaged" }),
    );
    await assert.rejects(migratePhotos(db, store, true), { status: 503 });
    assert.equal(
      JSON.parse(
        db.prepare("SELECT data FROM records WHERE id='ph0'").get().data,
      ).original,
      photo.original,
    );
  } finally {
    db.close();
  }
});
