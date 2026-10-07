import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import ExcelJS from "exceljs";
import sharp from "sharp";
import { openDatabase } from "../server/db.mjs";
import { createApp } from "../server/app.mjs";
import {
  messages,
  translate,
  normalizeLanguage,
  formatDate,
  formatTime,
} from "../shared/messages.ts";

let db, server, url;
before(async () => {
  db = openDatabase(":memory:");
  server = createApp({ db, demo: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port;
});
after(() => {
  server.close();
  db.close();
});
async function call(path, method = "GET", body, cookie, extraHeaders = {}) {
  const r = await fetch(url + "/api" + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...extraHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
async function login(role = "director") {
  return (await call("/auth/demo", "POST", { role })).cookie;
}

test("Russian is the API default and concurrent Kazakh requests stay isolated", async () => {
  const responses = await Promise.all(
    [undefined, "kk-KZ", "en-US"].map((language) =>
      fetch(url + "/api/bootstrap", {
        headers: language ? { "Accept-Language": language } : {},
      }),
    ),
  );
  for (let i = 0; i < responses.length; i++) {
    const response = responses[i];
    assert.equal(response.status, 401);
    assert.equal(
      response.headers.get("Content-Language"),
      i === 1 ? "kk" : "ru",
    );
    const { error } = await response.json();
    assert.match(error, /[А-Яа-яӘәІіҢңҒғҮүҰұҚқӨөҺһ]/);
    if (i === 1) assert.match(error, /кір/i);
  }
});

test("both translation catalogs preserve interpolation parameters and Kazakhstan formats", () => {
  const tokens = (value) =>
    [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [key, translations] of Object.entries(messages)) {
    for (const value of translations) {
      assert.ok(value?.trim(), key);
      assert.deepEqual(tokens(value), tokens(key), key);
    }
  }
  assert.equal(normalizeLanguage("kk-KZ"), "kk");
  assert.equal(normalizeLanguage("en-US"), "ru");
  assert.equal(
    formatDate("2026-09-23", "kk", "full"),
    "2026 ж. 23 қыркүйек, сәрсенбі",
  );
  assert.equal(
    formatDate("2026-09-23T20:30:00Z", "kk", "numeric"),
    "24.09.2026",
  );
  assert.equal(formatTime("2026-09-23T20:30:00Z"), "01:30");
  assert.equal(formatDate("2026-09-23", "ru", "weekday"), "ср");
  assert.equal(
    translate("kk", "Due {date}", { date: "23.09.2026" }),
    "Мерзімі: 23.09.2026",
  );
});

test("Russian and Kazakh assistant drafts detect shortages and retain exact original notes", async () => {
  const cookie = await login("foreman");
  for (const [language, raw] of [
    ["ru", "Не хватает кабеля. Кран простаивает."],
    ["kk", "Кабель жетіспейді. Кран бос тұр."],
  ]) {
    const result = await call(
      "/ai/improve",
      "POST",
      { project_id: "p1", raw_text: raw, context: {} },
      cookie,
      { "Accept-Language": language },
    );
    assert.equal(result.status, 200);
    assert.equal(result.data.result.completed, raw);
    assert.equal(result.data.result.risks.length, 2);
    assert.ok(result.data.result.suggested_request);
    assert.equal(
      result.data.result.missing_fields[1],
      translate(language, "Equipment"),
    );
    const saved = db
      .prepare("SELECT data FROM records WHERE id=?")
      .get(result.data.id);
    assert.equal(JSON.parse(saved.data).original, raw);
    assert.equal(JSON.parse(saved.data).language, language);
  }
});

test("Excel exports localize headers and statuses while preserving entered text", async () => {
  const cookie = await login();
  for (const language of ["ru", "kk"]) {
    const response = await fetch(
      url + "/api/export/xlsx?kind=request&lang=" + language,
      { headers: { Cookie: cookie } },
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Language"), language);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
    const sheet = book.worksheets[0];
    assert.equal(sheet.getCell("A1").value, translate(language, "Project"));
    assert.equal(sheet.getCell("B1").value, translate(language, "Title"));
    assert.ok(
      [
        translate(language, "Urgent"),
        translate(language, "Critical"),
        translate(language, "Normal"),
      ].includes(sheet.getCell("D2").value),
    );
    assert.match(String(sheet.getCell("G2").value), /\d{2}\.\d{2}\.\d{4}/);
    assert.equal(
      sheet.getCell("B2").value,
      db
        .prepare(
          "SELECT data FROM records WHERE kind='request' ORDER BY created_at DESC",
        )
        .all()
        .map((r) => JSON.parse(r.data).title)
        .find((title) => title === sheet.getCell("B2").value),
    );
  }
});
async function record(id, cookie) {
  return (await call("/bootstrap", "GET", undefined, cookie)).data.records.find(
    (r) => r.id === id,
  );
}
const request = {
  title: "Test cable",
  category: "material",
  priority: "urgent",
  quantity: 100,
  unit: "m",
  deadline: "2026-12-01",
  description: "Test",
  responsible: "Sara Kim",
};
const report = {
  title: "Test daily report",
  date: "2026-09-23",
  zone: "Zone A",
  raw_text: "12 workers installed cable. Not enough cable trays.",
  completed: "Installed cable.",
  workers: 12,
  equipment: "Crane",
  materials: "Cable",
  problems: "Shortage",
  weather: "Clear",
  signature: "Foreman",
};

test("authentication required and cookies protect sessions", async () => {
  assert.equal((await call("/bootstrap")).status, 401);
  const c = await login();
  assert.equal((await call("/bootstrap", "GET", undefined, c)).status, 200);
  assert.equal((await call("/auth/logout", "POST", {}, c)).status, 200);
  assert.equal((await call("/bootstrap", "GET", undefined, c)).status, 401);
});

test("native login uses revocable bearer sessions without leaking tokens to browser responses", async () => {
  const browser = await call("/auth/demo", "POST", { role: "director" });
  assert.equal(browser.data.session_token, undefined);
  const native = await call(
    "/auth/login",
    "POST",
    { email: "director@siteflow.demo", password: "Siteflow2026!" },
    undefined,
    { "X-Siteflow-Client": "mobile" },
  );
  assert.equal(native.status, 200);
  assert.match(native.data.session_token, /^[a-f0-9]{64}$/);
  assert.equal(native.cookie, undefined);
  assert.equal(native.data.password, undefined);
  const bearer = { Authorization: "Bearer " + native.data.session_token };
  assert.equal(
    (await call("/bootstrap", "GET", undefined, undefined, bearer)).status,
    200,
  );
  assert.equal(
    db
      .prepare("SELECT token FROM sessions WHERE token=?")
      .get(native.data.session_token),
    undefined,
  );
  for (const invalid of [
    "Bearer invalid",
    "Basic invalid",
    "Bearer " + "0".repeat(64),
  ]) {
    assert.equal(
      (
        await call("/bootstrap", "GET", undefined, browser.cookie, {
          Authorization: invalid,
        })
      ).status,
      401,
    );
  }
  assert.equal(
    (await call("/auth/logout", "POST", {}, undefined, bearer)).status,
    200,
  );
  assert.equal(
    (await call("/bootstrap", "GET", undefined, undefined, bearer)).status,
    401,
  );
  assert.equal(
    (await call("/bootstrap", "GET", undefined, browser.cookie)).status,
    200,
  );
});

test("native clients can create reports and access protected photos and exports; tenant and role checks still apply", async () => {
  const login = await call(
    "/auth/demo",
    "POST",
    { role: "foreman" },
    undefined,
    { "X-Siteflow-Client": "mobile" },
  );
  const headers = { Authorization: "Bearer " + login.data.session_token };
  const created = await call(
    "/records/report",
    "POST",
    { project_id: "p1", data: { ...report, title: "Native site report" } },
    undefined,
    headers,
  );
  assert.equal(created.status, 201);
  assert.equal(created.data.created_by, "user-foreman");
  const submitted = await call(
    `/records/${created.data.id}/status`,
    "POST",
    { status: "submitted", version: created.data.version },
    undefined,
    headers,
  );
  assert.equal(submitted.status, 200);
  assert.equal(
    (
      await call(
        `/records/${created.data.id}/status`,
        "POST",
        { status: "approved", version: submitted.data.version },
        undefined,
        headers,
      )
    ).status,
    403,
  );
  const png = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const photo = await call(
    "/records/photo",
    "POST",
    {
      project_id: "p1",
      data: {
        caption: "Native evidence",
        stage: "during",
        report_id: created.data.id,
        data_url: "data:image/png;base64," + png.toString("base64"),
      },
    },
    undefined,
    headers,
  );
  assert.equal(photo.status, 201);
  assert.equal(
    (await fetch(url + photo.data.data.url, { headers })).status,
    200,
  );
  const pdf = await fetch(
    url + `/api/export/pdf?kind=report&id=${created.data.id}`,
    { headers },
  );
  assert.equal(pdf.status, 200);
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  const company = await call(
    "/auth/register",
    "POST",
    {
      company: "Native independent team",
      name: "Mobile owner",
      email: "mobile-owner@test.example",
      password: "StrongNativePassword!",
    },
    undefined,
    { "X-Siteflow-Client": "mobile" },
  );
  assert.equal(company.status, 201);
  const other = { Authorization: "Bearer " + company.data.session_token };
  assert.equal(
    (await call("/bootstrap", "GET", undefined, undefined, other)).data.records
      .length,
    0,
  );
  assert.equal(
    (await fetch(url + photo.data.data.url, { headers: other })).status,
    404,
  );
  assert.equal(
    (
      await call(
        "/records/request",
        "POST",
        { project_id: "p1", data: request },
        undefined,
        other,
      )
    ).status,
    404,
  );
  db.prepare("UPDATE sessions SET expires_at=0 WHERE user_id=?").run(
    company.data.id,
  );
  assert.equal(
    (await call("/bootstrap", "GET", undefined, undefined, other)).status,
    401,
  );
});
test("cross-company IDs are inaccessible for read, create, status, photos and export", async () => {
  const signup = await call("/auth/register", "POST", {
    company: "Independent Construction",
    name: "Owner",
    email: "owner@test.example",
    password: "VeryStrongTest123!",
  });
  assert.equal(signup.status, 201);
  const c = signup.cookie;
  assert.equal(
    (await call("/bootstrap", "GET", undefined, c)).data.records.length,
    0,
  );
  assert.equal(
    (
      await call(
        "/records/request",
        "POST",
        { project_id: "p1", data: request },
        c,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await call(
        "/records/r0/status",
        "POST",
        { status: "accepted", version: 1 },
        c,
      )
    ).status,
    404,
  );
  assert.equal((await call("/photos/ph1", "GET", undefined, c)).status, 404);
  assert.equal(
    (
      await fetch(url + "/api/export/xlsx?project_id=p1", {
        headers: { Cookie: c },
      })
    ).status,
    404,
  );
});
test("assigned project restrictions are enforced for every linked record", async () => {
  const c = await login();
  const created = await call(
    "/users",
    "POST",
    {
      name: "Restricted foreman",
      email: "restricted@test.example",
      password: "VeryStrongTest123!",
      role: "foreman",
      project_ids: ["p2"],
    },
    c,
  );
  assert.equal(created.status, 201);
  const restricted = (
    await call("/auth/login", "POST", {
      email: "restricted@test.example",
      password: "VeryStrongTest123!",
    })
  ).cookie;
  const data = (await call("/bootstrap", "GET", undefined, restricted)).data;
  assert.ok(
    data.records.every((r) =>
      r.kind === "project" ? r.id === "p2" : r.project_id === "p2",
    ),
  );
  assert.equal(
    (
      await call(
        "/records/request",
        "POST",
        { project_id: "p1", data: request },
        restricted,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await call(
        "/records/comment",
        "POST",
        { project_id: "p2", data: { request_id: "r0", body: "Cross-project" } },
        restricted,
      )
    ).status,
    404,
  );
});
test("procurement permissions, sequential workflow and stale versions", async () => {
  const director = await login(),
    foreman = await login("foreman"),
    proc = await login("procurement");
  let r = (
    await call(
      "/records/request",
      "POST",
      { project_id: "p1", data: request },
      foreman,
    )
  ).data;
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "approved", version: r.version },
        director,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "accepted", version: r.version },
        foreman,
      )
    ).status,
    403,
  );
  r = (
    await call(
      "/records/" + r.id + "/status",
      "POST",
      { status: "accepted", version: r.version },
      proc,
    )
  ).data;
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "approved", version: r.version },
        proc,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "approved", version: 1 },
        director,
      )
    ).status,
    409,
  );
  r = (
    await call(
      "/records/" + r.id + "/status",
      "POST",
      { status: "approved", version: r.version },
      director,
    )
  ).data;
  assert.ok(r.data.approved_at);
  assert.equal(
    (
      await call(
        "/records/" + r.id,
        "PATCH",
        { data: { ...request, quantity: 999 }, version: r.version },
        director,
      )
    ).status,
    409,
  );
  for (const status of [
    "in_procurement",
    "purchased",
    "in_delivery",
    "delivered",
    "closed",
  ]) {
    const result = await call(
      "/records/" + r.id + "/status",
      "POST",
      { status, version: r.version },
      proc,
    );
    assert.equal(result.status, 200);
    r = result.data;
  }
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "new", version: r.version },
        director,
      )
    ).status,
    409,
  );
});
test("report provenance is retained and approval requires a manager", async () => {
  const foreman = await login("foreman"),
    director = await login();
  const generated = await call(
    "/ai/improve",
    "POST",
    { project_id: "p1", raw_text: report.raw_text, context: { workers: 12 } },
    foreman,
  );
  assert.equal(generated.status, 200);
  assert.equal(generated.data.provider, "local_rules");
  const created = await call(
    "/records/report",
    "POST",
    {
      project_id: "p1",
      data: {
        ...report,
        analysis_id: generated.data.id,
        approved_by: "forged",
      },
    },
    foreman,
  );
  assert.equal(created.status, 201);
  let r = created.data;
  assert.equal(r.status, "draft");
  assert.equal(r.data.approved_by, undefined);
  assert.ok(r.data.ai_result);
  assert.equal(
    (
      await call(
        "/records/" + r.id,
        "PATCH",
        {
          data: { ...report, raw_text: "Changed original" },
          version: r.version,
        },
        foreman,
      )
    ).status,
    400,
  );
  r = (
    await call(
      "/records/" + r.id + "/status",
      "POST",
      { status: "submitted", version: r.version },
      foreman,
    )
  ).data;
  assert.equal(
    (
      await call(
        "/records/" + r.id + "/status",
        "POST",
        { status: "approved", version: r.version },
        foreman,
      )
    ).status,
    403,
  );
  r = (
    await call(
      "/records/" + r.id + "/status",
      "POST",
      { status: "approved", version: r.version },
      director,
    )
  ).data;
  assert.equal(r.data.approved_by, "user-director");
  assert.equal(r.data.raw_text, report.raw_text);
  assert.ok(r.data.approved_at);
  assert.equal(
    (
      await call(
        "/records/" + r.id,
        "PATCH",
        { data: report, version: r.version },
        director,
      )
    ).status,
    403,
  );
});
test("AI draft cannot be attached to different source text or project", async () => {
  const c = await login("foreman");
  const a = (
    await call(
      "/ai/improve",
      "POST",
      { project_id: "p1", raw_text: report.raw_text },
      c,
    )
  ).data;
  assert.equal(
    (
      await call(
        "/records/report",
        "POST",
        { project_id: "p2", data: { ...report, analysis_id: a.id } },
        c,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "/records/report",
        "POST",
        {
          project_id: "p1",
          data: { ...report, raw_text: "Different notes", analysis_id: a.id },
        },
        c,
      )
    ).status,
    400,
  );
});
test("attendance prevents double check-ins and restricts operator identity", async () => {
  const proof =
    "data:image/png;base64," +
    (
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: "#abcabc" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
  const c = await login("foreman"),
    operator = await login("operator");
  assert.equal(
    (
      await call(
        "/attendance",
        "POST",
        { worker_id: "w0", action: "check_out" },
        operator,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await call(
        "/attendance",
        "POST",
        { worker_id: "w15", action: "check_in", data_url: proof },
        c,
      )
    ).status,
    201,
  );
  assert.equal(
    (
      await call(
        "/attendance",
        "POST",
        { worker_id: "w15", action: "check_in", data_url: proof },
        c,
      )
    ).status,
    409,
  );
  const out = await call(
    "/attendance",
    "POST",
    { worker_id: "w15", action: "check_out", data_url: proof },
    c,
  );
  assert.equal(out.status, 200);
  assert.ok(out.data.data.check_out);
  assert.equal(
    (
      await call(
        "/attendance",
        "POST",
        { worker_id: "w15", action: "check_out", data_url: proof },
        c,
      )
    ).status,
    409,
  );
});
test("equipment hours enforce reason, limit and one log per day", async () => {
  const c = await login("operator");
  const body = {
    equipment_id: "e0",
    date: "2098-10-01",
    working_hours: 3,
    idle_hours: 7,
    reason: "No material",
    signature: "Timur Askar",
  };
  assert.equal(
    (await call("/equipment-log", "POST", { ...body, reason: "" }, c)).status,
    400,
  );
  assert.equal(
    (await call("/equipment-log", "POST", { ...body, working_hours: 20 }, c))
      .status,
    400,
  );
  assert.equal((await call("/equipment-log", "POST", body, c)).status, 201);
  assert.equal((await call("/equipment-log", "POST", body, c)).status, 409);
});
test("photo originals are preserved, private, and validated", async () => {
  const c = await login();
  const bytes = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "#abcdef" },
  })
    .png()
    .toBuffer();
  const created = await call(
    "/records/photo",
    "POST",
    {
      project_id: "p1",
      data: {
        caption: "Test evidence",
        stage: "before",
        report_id: "dr1",
        data_url: "data:image/png;base64," + bytes.toString("base64"),
      },
    },
    c,
  );
  assert.equal(created.status, 201);
  assert.equal(created.data.data.original, undefined);
  assert.equal((await fetch(url + created.data.data.url)).status, 401);
  const result = await fetch(url + created.data.data.url, {
    headers: { Cookie: c },
  });
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
  assert.equal(
    (
      await call(
        "/records/photo",
        "POST",
        {
          project_id: "p1",
          data: {
            caption: "Invalid",
            stage: "after",
            data_url: "data:image/svg+xml;base64,AAAA",
          },
        },
        c,
      )
    ).status,
    400,
  );
});
test("Excel and PDF exports produce valid nonempty documents", async () => {
  const c = await login();
  const x = await fetch(url + "/api/export/xlsx?kind=request&project_id=p1", {
    headers: { Cookie: c },
  });
  assert.equal(x.status, 200);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await x.arrayBuffer()));
  assert.ok(book.worksheets[0].rowCount > 1);
  const pdf = await fetch(url + "/api/export/pdf?kind=report&id=dr1", {
    headers: { Cookie: c },
  });
  assert.equal(pdf.status, 200);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
  assert.ok(bytes.length > 1000);
});
test("camera URLs reject scripts and embedded credentials; cross-origin mutations rejected", async () => {
  const c = await login();
  for (const bad of ["javascript:alert(1)", "https://user:pass@camera.example"])
    assert.equal(
      (
        await call(
          "/records/camera",
          "POST",
          {
            project_id: "p1",
            data: { name: "Camera", zone: "Site", url: bad },
          },
          c,
        )
      ).status,
      400,
    );
  const r = await fetch(url + "/api/auth/logout", {
    method: "POST",
    headers: { Cookie: c, Origin: "https://untrusted.example" },
  });
  assert.equal(r.status, 403);
});
test("demo route is disabled when the production app disables it", async () => {
  const closed = createApp({ db, demo: false }).listen(0, "127.0.0.1");
  await once(closed, "listening");
  try {
    const r = await fetch(
      "http://127.0.0.1:" + closed.address().port + "/api/auth/demo",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    assert.equal(r.status, 404);
  } finally {
    closed.close();
  }
});

test("equipment requires evidence and enforces work, breaks and checkout with an immutable timeline", async () => {
  const c = await login("operator");
  const proof =
    "data:image/png;base64," +
    (
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: "white" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
  const event = (action, extra = {}) =>
    call(
      "/equipment/e0/check",
      "POST",
      { action, signature: "Operator", data_url: proof, ...extra },
      c,
    );
  assert.equal((await event("check_in", { data_url: undefined })).status, 400);
  assert.equal(
    (await event("check_in", { data_url: "data:image/png;base64,aGVsbG8=" }))
      .status,
    400,
  );
  const opened = await event("check_in");
  assert.equal(opened.status, 201);
  assert.equal(opened.data.data.check_in_evidence.original, undefined);
  assert.equal((await event("check_in")).status, 409);
  assert.equal((await event("pause", { reason: "Break" })).status, 409);
  const simultaneous = await Promise.all([event("start"), event("start")]);
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 409]);
  db.prepare(
    "UPDATE records SET data=json_set(data,'$.state_since',?) WHERE id=?",
  ).run(new Date(Date.now() - 3600000).toISOString(), opened.data.id);
  assert.equal((await event("check_out")).status, 409);
  assert.equal((await event("pause")).status, 400);
  assert.equal((await event("pause", { reason: "Restroom" })).status, 200);
  db.prepare(
    "UPDATE records SET data=json_set(data,'$.state_since',?) WHERE id=?",
  ).run(new Date(Date.now() - 120000).toISOString(), opened.data.id);
  assert.equal((await event("resume")).status, 200);
  assert.equal((await event("stop")).status, 200);
  const closed = await event("check_out");
  assert.equal(closed.status, 200);
  assert.equal(closed.data.status, "checked_out");
  assert.ok(
    closed.data.data.working_seconds >= 3600 &&
      closed.data.data.working_seconds < 3610,
  );
  assert.ok(
    closed.data.data.idle_seconds >= 120 && closed.data.data.idle_seconds < 130,
  );
  const workspace = (await call("/bootstrap", "GET", undefined, c)).data;
  const events = workspace.records.filter(
    (r) => r.kind === "equipmentEvent" && r.data.session_id === opened.data.id,
  );
  assert.equal(events.length, 6);
  assert.ok(
    events.every((r) => r.data.evidence.sha256 && !r.data.evidence.original),
  );
  const photo = await fetch(
    url + "/api/evidence/" + events[0].id + "/evidence",
    { headers: { Cookie: c } },
  );
  assert.equal(photo.status, 200);
  assert.equal(
    (
      await fetch(url + "/api/evidence/" + events[0].id + "/evidence", {
        headers: { Cookie: await login("procurement") },
      })
    ).status,
    404,
  );
});

test("role payloads, export scope, project roster, IT management and director protection", async () => {
  const director = await login();
  const procurement = await login("procurement");
  const data = (await call("/bootstrap", "GET", undefined, procurement)).data;
  assert.ok(
    data.records.every((r) =>
      ["project", "request", "comment"].includes(r.kind),
    ),
  );
  assert.ok(
    data.records
      .filter((r) => r.kind === "project")
      .every((r) => !("budget" in r.data)),
  );
  assert.equal(
    (
      await fetch(url + "/api/export/pdf?kind=report", {
        headers: { Cookie: procurement },
      })
    ).status,
    403,
  );
  const it = await login("it");
  assert.equal((await call("/users", "GET", undefined, it)).status, 200);
  assert.equal((await call("/audit", "GET", undefined, it)).status, 200);
  assert.equal(
    (await call("/audit", "GET", undefined, procurement)).status,
    403,
  );
  const body = {
    name: "Restricted user",
    email: "scope-employee@example.test",
    password: "LongPassword2026!",
    role: "foreman",
    project_ids: ["p2"],
  };
  const added = await call("/users", "POST", body, it);
  assert.equal(added.status, 201);
  const employee = await call("/auth/login", "POST", {
    email: body.email,
    password: body.password,
  });
  const scope = (await call("/bootstrap", "GET", undefined, employee.cookie))
    .data;
  assert.ok(scope.records.every((r) => r.project_id === "p2" || r.id === "p2"));
  assert.equal(
    (
      await call(
        "/users/user-director",
        "PATCH",
        { name: "Changed", role: "foreman", project_ids: [], disabled: true },
        it,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/users",
        "POST",
        { ...body, email: "illegal-director@example.test", role: "director" },
        it,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/users/" + added.data.id,
        "PATCH",
        {
          name: body.name,
          role: "operator",
          project_ids: ["p2"],
          disabled: true,
        },
        it,
      )
    ).status,
    200,
  );
  assert.equal(
    (await call("/bootstrap", "GET", undefined, employee.cookie)).status,
    401,
  );
  assert.equal(
    (
      await call("/auth/login", "POST", {
        email: body.email,
        password: body.password,
      })
    ).status,
    401,
  );
  const pm = await call(
    "/users",
    "POST",
    {
      ...body,
      email: "scoped-pm@example.test",
      role: "project_manager",
      project_ids: ["p1"],
    },
    director,
  );
  assert.equal(pm.status, 201);
  const pmLogin = await call("/auth/login", "POST", {
    email: "scoped-pm@example.test",
    password: body.password,
  });
  const roster = await call("/users", "GET", undefined, pmLogin.cookie);
  assert.equal(roster.status, 200);
  assert.ok(roster.data.every((u) => u.project_ids.every((id) => id === "p1")));
  assert.ok(!roster.data.some((u) => u.id === added.data.id));
});

test("attendance evidence cannot be omitted or exposed in bootstrap; admin feature settings persist", async () => {
  const c = await login("foreman");
  assert.equal(
    (
      await call(
        "/attendance",
        "POST",
        { worker_id: "w15", action: "check_in" },
        c,
      )
    ).status,
    400,
  );
  const workspace = (await call("/bootstrap", "GET", undefined, c)).data;
  assert.ok(
    workspace.records
      .filter((r) => r.kind === "attendance")
      .every(
        (r) =>
          !r.data.check_in_evidence?.original &&
          !r.data.check_out_evidence?.original,
      ),
  );
  const admin = await login("admin");
  assert.equal(
    (await call("/features", "PATCH", { cameras: false, assistant: false }, c))
      .status,
    403,
  );
  assert.equal(
    (
      await call(
        "/features",
        "PATCH",
        { cameras: false, assistant: false },
        admin,
      )
    ).status,
    200,
  );
  assert.equal(
    (await call("/bootstrap", "GET", undefined, c)).data.features.assistant,
    false,
  );
  assert.equal(
    (
      await call(
        "/ai/improve",
        "POST",
        { project_id: "p1", raw_text: "Site report" },
        c,
      )
    ).status,
    403,
  );
  await call("/features", "PATCH", { cameras: true, assistant: true }, admin);
});

test("project codes are automatic and stable; numeric and phone boundaries apply on the API", async () => {
  const cookie = await login();
  const data = {
    name: "Validation project",
    location: "Almaty",
    manager: "Manager",
    end_date: "2027-01-01",
    progress: 80,
    planned: 20,
    budget: 0.5,
  };
  for (const invalid of [
    { progress: -1 },
    { progress: 101 },
    { planned: 101 },
    { budget: -1 },
    { budget: 1e13 },
    { budget: 1.001 },
    { end_date: "2027-02-30" },
  ]) {
    assert.equal(
      (
        await call(
          "/records/project",
          "POST",
          { data: { ...data, ...invalid } },
          cookie,
        )
      ).status,
      400,
    );
  }
  const first = await call("/records/project", "POST", { data }, cookie);
  assert.equal(first.status, 201);
  assert.match(first.data.data.code, /^P-[0-9A-F]{6}$/);
  const second = await call("/records/project", "POST", { data }, cookie);
  assert.notEqual(first.data.data.code, second.data.data.code);
  const edited = await call(
    "/records/" + first.data.id,
    "PATCH",
    { version: first.data.version, data: { ...data, code: "MANUAL" } },
    cookie,
  );
  assert.equal(edited.status, 200);
  assert.equal(edited.data.data.code, first.data.data.code);
  for (const phone of ["abc", "123", "77012345678", "+00000000000"]) {
    assert.equal(
      (
        await call(
          "/records/worker",
          "POST",
          {
            project_id: first.data.id,
            data: { name: "Worker", trade: "Welder", phone },
          },
          cookie,
        )
      ).status,
      400,
    );
  }
  const worker = await call(
    "/records/worker",
    "POST",
    {
      project_id: first.data.id,
      data: { name: "Worker", trade: "Welder", phone: "+7 (701) 234-56-78", email: "worker-validation@example.com" },
    },
    cookie,
  );
  assert.equal(worker.status, 201);
  assert.equal(worker.data.data.phone, "+77012345678");
  assert.equal(worker.data.account.email, "worker-validation@example.com");
  assert.ok(worker.data.account.temporary_password.length >= 12);
});

test("director-created worker receives a scoped account and must change the temporary password", async () => {
  const director = await login();
  const email = "worker-onboarding@example.com";
  const created = await call("/records/worker", "POST", {
    project_id: "p1",
    data: { name: "New employee", trade: "Electrician", email },
  }, director);
  assert.equal(created.status, 201);
  assert.equal(created.data.account.email, email);
  assert.equal(created.data.data.user_id, db.prepare("SELECT id FROM users WHERE email=?").get(email).id);
  const signIn = await call("/auth/login", "POST", {
    email,
    password: created.data.account.temporary_password,
  });
  assert.equal(signIn.status, 200);
  const employee = signIn.cookie;
  const bootstrap = await call("/bootstrap", "GET", undefined, employee);
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.data.user.role, "worker");
  assert.equal(bootstrap.data.user.must_change_password, true);
  assert.ok(bootstrap.data.records.some((record) => record.id === created.data.id));
  assert.ok(bootstrap.data.records.every((record) => record.project_id === "p1" || record.id === "p1"));
  assert.equal((await call("/records/worker", "POST", { project_id: "p1", data: created.data.data }, employee)).status, 403);
  assert.equal((await call("/auth/change-password", "POST", { current_password: "wrong", new_password: "new-secure-password-123" }, employee)).status, 403);
  assert.equal((await call("/auth/change-password", "POST", { current_password: created.data.account.temporary_password, new_password: "new-secure-password-123" }, employee)).status, 200);
  assert.equal((await call("/bootstrap", "GET", undefined, employee)).data.user.must_change_password, false);
  assert.equal((await call("/records/report", "POST", { project_id: "p1", data: report }, director)).status, 403);
});

test("schedule tasks are project-scoped and the production journal exports approved reports", async () => {
  const director = await login();
  const foreman = await login("foreman");
  const task = await call("/records/task", "POST", {
    project_id: "p1",
    data: { title: "Electrical installation", start_date: "2027-02-01", end_date: "2027-02-10", progress: 25, milestone: false },
  }, director);
  assert.equal(task.status, 201);
  assert.equal(task.data.status, "active");
  assert.equal((await call("/records/task", "POST", { project_id: "p1", data: { title: "Bad dates", start_date: "2027-02-10", end_date: "2027-02-01", progress: 0 } }, director)).status, 400);
  assert.equal((await call("/records/task", "POST", { project_id: "p1", data: task.data.data }, foreman)).status, 403);
  const journalText = "Installed electrical conduit in zone B";
  let entry = await call("/records/report", "POST", { project_id: "p1", data: {
    ...report,
    title: "Journal export fixture",
    raw_text: journalText,
    completed: journalText,
    journal: { description: journalText, unit: "m", quantity: 15, crew: "Electrical crew", materials: "Conduit inspected", supervisor: "Inspector", inspection_notes: "Accepted" },
  } }, foreman);
  assert.equal(entry.status, 201);
  entry = await call(`/records/${entry.data.id}/status`, "POST", { status: "submitted", version: entry.data.version }, foreman);
  entry = await call(`/records/${entry.data.id}/status`, "POST", { status: "approved", version: entry.data.version }, director);
  assert.equal(entry.status, 200);
  const xlsx = await fetch(url + "/api/export/xlsx?kind=journal&project_id=p1", { headers: { Cookie: director } });
  assert.equal(xlsx.status, 200);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await xlsx.arrayBuffer()));
  assert.ok(book.worksheets[0].getSheetValues().flat().some((value) => String(value).includes(journalText)));
  const pdf = await fetch(url + "/api/export/pdf?kind=journal&project_id=p1", { headers: { Cookie: director } });
  assert.equal(pdf.status, 200);
  assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0, 8).toString(), /%PDF-/);
});

test("form validation preserves numeric meaning and rejects malformed input before conversion", async () => {
  const { prepareForm } = await import("../shared/form-rules.ts");
  const project = {
    name: "A",
    location: "B",
    manager: "C",
    end_date: "2027-01-01",
    progress: "100",
    planned: "0",
    budget: "0.50",
  };
  assert.equal(prepareForm("project", project).budget, 0.5);
  assert.equal(prepareForm("project", { ...project, budget: "" }).budget, 0);
  for (const budget of ["01", "00.5", "1e3", "-1", "NaN", "1.001"])
    assert.throws(() => prepareForm("project", { ...project, budget }));
  assert.throws(() => prepareForm("project", { ...project, progress: "101" }));
  assert.throws(() =>
    prepareForm("equipmentLog", {
      equipment_id: "equipment",
      date: "2027-01-01",
      signature: "A",
      working_hours: "20",
      idle_hours: "5",
    }),
  );
});
