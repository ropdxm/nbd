import express from "express";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { z, ZodError } from "zod";
import { createPhotoStore, normalizePhoto } from "./photo-storage.mjs";
import {
  openDatabase,
  decode,
  insertRecord,
  audit,
  roles,
  passwordHash,
  verifyPassword,
} from "./db.mjs";
import { improveReport, reportAiProvider } from "./ai.mjs";
import { exportRecords, exportProductionJournal } from "./exports.mjs";
import { normalizeLanguage, translate } from "../shared/messages.ts";
import { normalizePhone, validPhone } from "../shared/form-rules.ts";

const managers = ["director", "admin", "project_manager"];
const text = z.string().trim().max(10000);
const name = z.string().trim().min(1).max(180);
const date = z.iso.date();
const schemas = {
  project: z.object({
    name,
    location: name,
    code: z.string().trim().max(8).default(""),
    description: text.default(""),
    manager: name,
    end_date: date,
    progress: z.number().min(0).max(100).default(0),
    planned: z.number().min(0).max(100).default(0),
    budget: z
      .number()
      .min(0)
      .max(1e12)
      .refine(
        (v) =>
          Math.abs(v - Math.round(v * 100) / 100) <=
          Number.EPSILON * Math.max(1, v),
        "Use at most two decimal places.",
      )
      .default(0),
  }),
  worker: z.object({
    name,
    trade: name,
    email: z.union([z.email(), z.literal("")]).default(""),
    phone: z
      .string()
      .trim()
      .max(40)
      .refine(
        validPhone,
        "Use international phone format, for example +77012345678.",
      )
      .transform(normalizePhone)
      .default(""),
    user_id: z.string().nullable().default(null),
  }),
  task: z
    .object({
      title: name,
      start_date: date,
      end_date: date,
      progress: z.number().min(0).max(100),
      milestone: z.boolean().default(false),
      description: text.default(""),
    })
    .refine((data) => data.start_date <= data.end_date, {
      message: "Task end date cannot be before its start date.",
      path: ["end_date"],
    }),
  equipment: z.object({
    name,
    type: name,
    plate: z.string().max(40),
    operator: name,
    operator_id: z.string().nullable().default(null),
  }),
  report: z.object({
    title: name,
    date,
    zone: name,
    raw_text: text.min(1),
    completed: text.min(1),
    workers: z.number().int().min(0).max(100000),
    equipment: text.default(""),
    materials: text.default(""),
    problems: text.default(""),
    weather: z.string().max(120).default(""),
    signature: name,
    analysis_id: z.string().nullable().default(null),
    journal: z
      .object({
        description: text.default(""),
        unit: z.string().trim().max(30).default(""),
        quantity: z.union([z.number().min(0).max(1e9), z.null()]).default(null),
        crew: text.default(""),
        materials: text.default(""),
        supervisor: text.default(""),
        inspection_notes: text.default(""),
      })
      .default({}),
  }),
  request: z.object({
    title: name,
    category: z.enum([
      "material",
      "tool",
      "equipment",
      "fuel",
      "service",
      "other",
    ]),
    priority: z.enum(["normal", "urgent", "critical"]),
    quantity: z.number().min(0.01).max(1e9),
    unit: z.string().trim().min(1).max(30),
    deadline: date,
    description: text.default(""),
    responsible: name,
  }),
  camera: z.object({
    name,
    zone: name,
    provider: z.string().max(80).default("NVR"),
    url: z.url().refine((v) => {
      const u = new URL(v);
      return (
        ["http:", "https:"].includes(u.protocol) && !u.username && !u.password
      );
    }, "Use an HTTP(S) link without embedded passwords."),
    description: text.default(""),
  }),
  comment: z.object({ request_id: name, body: text.min(1) }),
  photo: z.object({
    caption: name,
    stage: z.enum(["before", "during", "after"]),
    report_id: z.string().nullable().default(null),
    data_url: z.string().max(16001000),
  }),
};
const permissions = {
  project: managers,
  worker: [...managers, "foreman"],
  task: ["director", "project_manager"],
  equipment: managers,
  report: ["foreman"],
  request: [...managers, "foreman", "procurement"],
  camera: managers,
  photo: [...managers, "foreman", "operator"],
  comment: [...managers, "foreman", "procurement"],
};
export const transitions = {
  new: ["accepted", "rejected"],
  accepted: ["approved", "rejected"],
  approved: ["in_procurement", "rejected"],
  in_procurement: ["purchased"],
  purchased: ["in_delivery"],
  in_delivery: ["delivered"],
  delivered: ["closed"],
  closed: [],
  rejected: [],
};
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function publicUser(u) {
  const { password, ...safe } = u;
  return {
    ...safe,
    disabled: !!u.disabled,
    must_change_password: !!u.must_change_password,
    project_ids: JSON.parse(u.project_ids),
  };
}
function canProject(user, id) {
  return (
    ["director", "admin", "it"].includes(user.role) ||
    JSON.parse(user.project_ids).includes(id)
  );
}
function visible(user, r, db) {
  if (user.role === "worker") {
    if (!["project", "worker", "attendance"].includes(r.kind)) return false;
    if (r.kind === "worker" && r.data.user_id !== user.id) return false;
    if (r.kind === "attendance") {
      const worker = decode(
        db.prepare("SELECT * FROM records WHERE id=? AND company_id=?").get(
          r.data.worker_id,
          user.company_id,
        ),
      );
      if (!worker || worker.data.user_id !== user.id) return false;
    }
  }
  if (
    user.role === "procurement" &&
    !["project", "request", "comment"].includes(r.kind)
  )
    return false;
  if (
    user.role === "operator" &&
    ![
      "project",
      "equipment",
      "equipmentSession",
      "equipmentLog",
      "equipmentEvent",
      "worker",
      "attendance",
      "photo",
    ].includes(r.kind)
  )
    return false;
  if (
    user.role === "operator" &&
    r.kind === "equipment" &&
    r.data.operator_id !== user.id
  )
    return false;
  if (
    user.role === "operator" &&
    r.kind === "worker" &&
    r.data.user_id !== user.id
  )
    return false;
  if (
    user.role === "operator" &&
    r.kind === "photo" &&
    r.created_by !== user.id
  )
    return false;
  if (
    user.role === "operator" &&
    [
      "attendance",
      "equipmentSession",
      "equipmentLog",
      "equipmentEvent",
    ].includes(r.kind)
  ) {
    const asset = decode(
      db
        .prepare("SELECT * FROM records WHERE id=? AND company_id=?")
        .get(r.data.worker_id || r.data.equipment_id, user.company_id),
    );
    if (!asset || (asset.data.user_id || asset.data.operator_id) !== user.id)
      return false;
  }
  return (
    r.company_id === user.company_id &&
    canProject(user, r.kind === "project" ? r.id : r.project_id)
  );
}
function safeRecord(r) {
  if (["attendance", "equipmentSession", "equipmentEvent"].includes(r.kind)) {
    const data = { ...r.data };
    for (const key of ["check_in_evidence", "check_out_evidence", "evidence"]) {
      if (data[key]) {
        const { original, storage, ...meta } = data[key];
        data[key] = meta;
      }
    }
    return { ...r, data };
  }
  if (r.kind === "photo") {
    const { original, storage, ...data } = r.data;
    return { ...r, data };
  }
  return r;
}
export function createApp({
  db = openDatabase(),
  demo = true,
  photoStore = createPhotoStore(),
} = {}) {
  const app = express();
  const aiProvider = reportAiProvider();
  app.disable("x-powered-by");
  const proxyHops = Number(process.env.TRUST_PROXY || 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5)
    throw new Error("TRUST_PROXY must be a hop count between 0 and 5.");
  if (proxyHops) app.set("trust proxy", proxyHops);
  app.use(express.json({ limit: "18mb" }));
  app.use("/api", (req, res, next) => {
    // Locale affects messages only, never record values, enums or permissions.
    req.language = normalizeLanguage(req.headers["accept-language"]);
    const json = res.json.bind(res);
    res.json = (body) =>
      json(
        body && typeof body.error === "string"
          ? { ...body, error: translate(req.language, body.error) }
          : body,
      );
    res.set("Content-Language", req.language);
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    });
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin
    ) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host)
          return res
            .status(403)
            .json({ error: "Cross-origin requests are not allowed." });
      } catch {
        return res.status(403).json({ error: "Invalid origin." });
      }
    }
    next();
  });
  const attempts = new Map();
  function throttle(key, max, windowMs) {
    const now = Date.now();
    if (attempts.size > 10000)
      for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const a = attempts.get(key);
    if (a && a.until > now) {
      if (a.count >= max)
        fail(429, "Too many attempts. Please try again later.");
      a.count++;
    } else attempts.set(key, { count: 1, until: now + windowMs });
  }
  function session(req, res, user, status = 200) {
    audit(db, user, { id: user.id }, "Signed in");
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
      createHash("sha256").update(token).digest("hex"),
      user.id,
      Date.now() + 86400000,
    );
    // Native clients keep this opaque token in the platform's secure storage.
    // Browser clients continue to use an HttpOnly cookie, without a token in JSON.
    if (req.get("X-Siteflow-Client") === "mobile") {
      return res
        .status(status)
        .json({ ...publicUser(user), session_token: token });
    }
    res.cookie("siteflow_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.COOKIE_SECURE === "true",
      maxAge: 86400000,
      path: "/",
    });
    res.status(status).json(publicUser(user));
  }
  app.get("/api/health", (_req, res) => {
    try {
      db.prepare("SELECT id FROM companies LIMIT 1").get();
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.get("/api/config", (_req, res) =>
    res.json({
      demo,
      ai: aiProvider,
    }),
  );
  app.post("/api/auth/demo", (req, res) => {
    if (!demo) fail(404, "Demo access is disabled.");
    const role = z.enum(roles).parse(req.body.role || "director");
    const user = db
      .prepare("SELECT * FROM users WHERE email=?")
      .get(role + "@siteflow.demo");
    if (!user || user.disabled) fail(404, "Demo account unavailable.");
    session(req, res, user);
  });
  app.post("/api/auth/login", (req, res) => {
    throttle(req.ip, 12, 900000);
    const body = z
      .object({ email: z.email(), password: z.string().min(1).max(200) })
      .parse(req.body);
    const user = db
      .prepare("SELECT * FROM users WHERE email=?")
      .get(body.email.toLowerCase());
    if (!user || user.disabled || !verifyPassword(body.password, user.password))
      fail(401, "Email or password is incorrect.");
    session(req, res, user);
  });
  app.post("/api/auth/register", (req, res) => {
    throttle(req.ip + "register", 5, 3600000);
    const b = z
      .object({
        name,
        company: name,
        email: z.email(),
        password: z.string().min(12).max(200),
      })
      .parse(req.body);
    if (
      db
        .prepare("SELECT id FROM users WHERE email=?")
        .get(b.email.toLowerCase())
    )
      fail(409, "An account with that email already exists.");
    const id = randomUUID(),
      company_id = randomUUID(),
      now = new Date().toISOString();
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO companies VALUES (?,?,?,?)").run(
        company_id,
        b.company,
        "#1b3933",
        now,
      );
      db.prepare(
        "INSERT INTO users (id,company_id,name,email,password,role,project_ids,created_at) VALUES (?,?,?,?,?,?,?,?)",
      ).run(
        id,
        company_id,
        b.name,
        b.email.toLowerCase(),
        passwordHash(b.password),
        "director",
        "[]",
        now,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(id);
    session(req, res, user, 201);
  });
  app.use("/api", (req, res, next) => {
    const cookieToken = req.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("siteflow_session="))
      ?.slice(17);
    // An explicitly supplied, invalid bearer must never fall back to a cookie.
    const token =
      req.headers.authorization !== undefined
        ? /^Bearer ([a-f0-9]{64})$/i.exec(req.headers.authorization)?.[1]
        : cookieToken;
    if (!token)
      return res.status(401).json({ error: "Please sign in to continue." });
    req.sessionHash = createHash("sha256").update(token).digest("hex");
    req.user = db
      .prepare(
        "SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires_at>?",
      )
      .get(req.sessionHash, Date.now());
    if (!req.user || req.user.disabled)
      return res
        .status(401)
        .json({ error: "Your session has expired. Please sign in again." });
    if (
      req.user.must_change_password &&
      !["/bootstrap", "/auth/change-password", "/auth/logout"].includes(req.path)
    )
      return res.status(403).json({ error: "Change your temporary password to continue." });
    next();
  });
  function scoped(req, id, kind) {
    const r = decode(
      db
        .prepare("SELECT * FROM records WHERE id=? AND company_id=?")
        .get(id, req.user.company_id),
    );
    if (!r || !visible(req.user, r, db) || (kind && r.kind !== kind))
      fail(404, "Record not found.");
    return r;
  }
  function features(user) {
    const row = db
      .prepare("SELECT * FROM company_settings WHERE company_id=?")
      .get(user.company_id);
    return {
      cameras: row ? !!row.cameras : true,
      assistant: row ? !!row.assistant : true,
    };
  }
  function all(user) {
    return db
      .prepare(
        "SELECT * FROM records WHERE company_id=? ORDER BY created_at DESC",
      )
      .all(user.company_id)
      .map(decode)
      .filter((r) => visible(user, r, db));
  }
  function allow(user, accepted) {
    if (!accepted.includes(user.role))
      fail(403, "Your role does not have permission for this action.");
  }
  function update(req, r, data, status, action) {
    const expected = z.number().int().parse(req.body.version);
    if (expected !== r.version)
      fail(409, "This record changed. Refresh and try again.");
    const now = new Date().toISOString();
    const result = db
      .prepare(
        "UPDATE records SET data=?,status=?,version=version+1,updated_at=? WHERE id=? AND version=?",
      )
      .run(JSON.stringify(data), status, now, r.id, expected);
    if (result.changes !== 1)
      fail(409, "This record changed. Refresh and try again.");
    audit(db, req.user, r, action, { from: r.status, to: status });
    return safeRecord(scoped(req, r.id));
  }
  app.post("/api/auth/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token=?").run(req.sessionHash);
    audit(db, req.user, { id: req.user.id }, "Signed out");
    res.clearCookie("siteflow_session", { path: "/" });
    res.json({ ok: true });
  });
  app.post("/api/auth/change-password", (req, res) => {
    const body = z
      .object({
        current_password: z.string(),
        new_password: z.string().min(12).max(200),
      })
      .parse(req.body);
    if (!verifyPassword(body.current_password, req.user.password))
      fail(403, "Current password is incorrect.");
    if (body.current_password === body.new_password)
      fail(400, "Choose a different password.");
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE users SET password=?,must_change_password=0 WHERE id=?",
      ).run(passwordHash(body.new_password), req.user.id);
      db.prepare("DELETE FROM sessions WHERE user_id=? AND token<>?").run(
        req.user.id,
        req.sessionHash,
      );
      audit(db, req.user, { id: req.user.id }, "Password changed");
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.json({ ok: true });
  });
  app.get("/api/bootstrap", (req, res) => {
    const user = req.user;
    const records = all(user);
    const activity = db
      .prepare(
        "SELECT a.*,u.name as user_name FROM audit_logs a JOIN users u ON u.id=a.user_id WHERE a.company_id=? ORDER BY a.created_at DESC LIMIT 100",
      )
      .all(user.company_id)
      .filter(
        (a) =>
          ["director", "admin", "it"].includes(user.role) ||
          (a.project_id &&
            canProject(user, a.project_id) &&
            (!["operator", "procurement", "worker"].includes(user.role) ||
              a.user_id === user.id)),
      );
    res.json({
      user: publicUser(user),
      company: db
        .prepare("SELECT * FROM companies WHERE id=?")
        .get(user.company_id),
      records: records.map((r) => {
        const safe = safeRecord(r);
        if (
          r.kind === "project" &&
          ["operator", "procurement", "foreman", "worker"].includes(user.role)
        ) {
          const { budget, manager, ...data } = safe.data;
          return { ...safe, data };
        }
        return safe;
      }),
      activity,
      ai: aiProvider,
      demo,
      features: features(user),
    });
  });
  app.get("/api/users", (req, res) => {
    allow(req.user, [...managers, "it"]);
    res.json(
      db
        .prepare("SELECT * FROM users WHERE company_id=? ORDER BY name")
        .all(req.user.company_id)
        .filter(
          (u) =>
            req.user.role !== "project_manager" ||
            JSON.parse(u.project_ids).some((id) =>
              JSON.parse(req.user.project_ids).includes(id),
            ),
        )
        .map((u) => {
          const safe = publicUser(u);
          if (req.user.role === "project_manager")
            safe.project_ids = safe.project_ids.filter((id) =>
              canProject(req.user, id),
            );
          return safe;
        }),
    );
  });
  app.post("/api/users", (req, res) => {
    allow(req.user, ["admin", "director", "it"]);
    const b = z
      .object({
        name,
        email: z.email(),
        password: z.string().min(12).max(200),
        role: z.enum(roles),
        project_ids: z.array(z.string()),
      })
      .parse(req.body);
    if (req.user.role !== "director" && ["director", "admin"].includes(b.role))
      fail(403, "Only the director can assign this role.");
    b.project_ids.forEach((id) => scoped(req, id, "project"));
    if (
      db
        .prepare("SELECT id FROM users WHERE email=?")
        .get(b.email.toLowerCase())
    )
      fail(409, "That email is already registered.");
    const id = randomUUID();
    db.prepare(
      "INSERT INTO users (id,company_id,name,email,password,role,project_ids,created_at) VALUES (?,?,?,?,?,?,?,?)",
    ).run(
      id,
      req.user.company_id,
      b.name,
      b.email.toLowerCase(),
      passwordHash(b.password),
      b.role,
      JSON.stringify(b.project_ids),
      new Date().toISOString(),
    );
    audit(db, req.user, { id }, "User created", { role: b.role });
    res
      .status(201)
      .json(publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(id)));
  });
  app.patch("/api/users/:id", (req, res) => {
    allow(req.user, ["director", "admin", "it"]);
    const u = db
      .prepare("SELECT * FROM users WHERE id=? AND company_id=?")
      .get(req.params.id, req.user.company_id);
    if (!u) fail(404, "Record not found.");
    const b = z
      .object({
        name,
        role: z.enum(roles),
        project_ids: z.array(z.string()),
        disabled: z.boolean().default(false),
      })
      .parse(req.body);
    if (
      u.id === req.user.id ||
      u.role === "director" ||
      (req.user.role !== "director" &&
        (u.role === "admin" || ["admin", "director"].includes(b.role)))
    )
      fail(403, "This account is protected.");
    b.project_ids.forEach((id) => scoped(req, id, "project"));
    db.exec("BEGIN");
    try {
      db.prepare(
        "UPDATE users SET name=?,role=?,project_ids=?,disabled=? WHERE id=?",
      ).run(
        b.name,
        b.role,
        JSON.stringify(b.project_ids),
        Number(b.disabled),
        u.id,
      );
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
      audit(db, req.user, { id: u.id }, "User updated", {
        before: {
          role: u.role,
          project_ids: JSON.parse(u.project_ids),
          disabled: !!u.disabled,
        },
        after: b,
      });
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.json(
      publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(u.id)),
    );
  });
  app.get("/api/audit", (req, res) => {
    allow(req.user, ["director", "admin", "it"]);
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .parse(req.query.offset || 0);
    const rows = db
      .prepare(
        "SELECT a.*,u.name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.company_id=? ORDER BY a.created_at DESC,a.id DESC LIMIT 100 OFFSET ?",
      )
      .all(req.user.company_id, offset);
    res.json({ rows, next_offset: rows.length === 100 ? offset + 100 : null });
  });
  app.patch("/api/features", (req, res) => {
    allow(req.user, ["admin"]);
    const b = z
      .object({ cameras: z.boolean(), assistant: z.boolean() })
      .parse(req.body);
    db.prepare(
      "INSERT INTO company_settings(company_id,cameras,assistant) VALUES (?,?,?) ON CONFLICT(company_id) DO UPDATE SET cameras=excluded.cameras,assistant=excluded.assistant",
    ).run(req.user.company_id, Number(b.cameras), Number(b.assistant));
    audit(db, req.user, { id: req.user.company_id }, "Features updated", b);
    res.json(b);
  });
  app.patch("/api/company", (req, res) => {
    allow(req.user, ["admin", "director"]);
    const b = z
      .object({ name, color: z.string().regex(/^#[0-9a-fA-F]{6}$/) })
      .parse(req.body);
    db.prepare("UPDATE companies SET name=?,color=? WHERE id=?").run(
      b.name,
      b.color,
      req.user.company_id,
    );
    audit(db, req.user, { id: req.user.company_id }, "Company updated", b);
    res.json(b);
  });
  app.post("/api/records/:kind", async (req, res) => {
    const kind = req.params.kind;
    if (!schemas[kind]) fail(404, "Unknown record type.");
    allow(req.user, permissions[kind]);
    if (kind === "camera" && !features(req.user).cameras)
      fail(403, "This module is disabled.");
    if (kind === "project") allow(req.user, ["director", "admin"]);
    let data = schemas[kind].parse(req.body.data);
    if (kind === "project") {
      let code;
      do {
        code = "P-" + randomBytes(3).toString("hex").toUpperCase();
      } while (
        db
          .prepare(
            "SELECT id FROM records WHERE company_id=? AND kind='project' AND json_extract(data, '$.code')=?",
          )
          .get(req.user.company_id, code)
      );
      data.code = code;
    }
    const project =
      kind === "project" ? null : z.string().parse(req.body.project_id);
    if (project) scoped(req, project, "project");
    if (["worker", "equipment"].includes(kind)) {
      const uid = data.user_id || data.operator_id;
      if (uid) {
        const u = db
          .prepare("SELECT * FROM users WHERE id=? AND company_id=?")
          .get(uid, req.user.company_id);
        if (!u || u.disabled || !canProject(u, project))
          fail(400, "Assigned user must belong to this project.");
      }
    }
    if (kind === "comment") {
      const r = scoped(req, data.request_id, "request");
      if (r.project_id !== project)
        fail(400, "Request must belong to the selected project.");
    }
    if (kind === "report" && data.analysis_id) {
      const a = scoped(req, data.analysis_id, "analysis");
      if (
        a.project_id !== project ||
        a.created_by !== req.user.id ||
        a.data.original !== data.raw_text
      )
        fail(400, "Assistant draft does not match these original notes.");
      data.ai_result = a.data.result;
      data.ai_provider = a.data.provider;
    }
    const id = randomUUID();
    let account = null;
    if (kind === "worker") {
      data.email = data.email.toLowerCase();
      if (req.user.role === "director" && !data.user_id) {
        if (!data.email)
          fail(400, "An email is required to create the worker account.");
        if (db.prepare("SELECT id FROM users WHERE email=?").get(data.email))
          fail(409, "That email is already registered.");
        account = {
          id: randomUUID(),
          email: data.email,
          temporary_password: randomBytes(18).toString("base64url"),
        };
        data.user_id = account.id;
      }
    }
    if (kind === "photo") {
      if (data.report_id) {
        const r = scoped(req, data.report_id, "report");
        if (r.project_id !== project)
          fail(400, "Report must belong to this project.");
      }
      const image = await normalizePhoto(data.data_url);
      const stored = await photoStore.put(req.user.company_id, image);
      req.uploadedPhotos = [stored];
      const { data_url, ...rest } = data;
      data = { ...rest, ...stored, url: "/api/photos/" + id, sample: false };
    }
    let record;
    db.exec("BEGIN IMMEDIATE");
    try {
      if (account) {
        db.prepare(
          "INSERT INTO users (id,company_id,name,email,password,role,project_ids,created_at,must_change_password) VALUES (?,?,?,?,?,?,?,?,1)",
        ).run(
          account.id,
          req.user.company_id,
          data.name,
          account.email,
          passwordHash(account.temporary_password),
          "worker",
          JSON.stringify([project]),
          new Date().toISOString(),
        );
        audit(db, req.user, { id: account.id, project_id: project }, "Worker account created");
      }
      record = insertRecord(
        db,
        req.user,
        kind,
        project,
        data,
        kind === "report"
          ? "draft"
          : kind === "task"
            ? data.progress === 100
              ? "completed"
              : "active"
          : kind === "request"
            ? "new"
            : kind === "project"
              ? data.progress === 100
                ? "completed"
                : data.progress < data.planned
                  ? "at_risk"
                  : "on_track"
              : "active",
        id,
      );
      if (kind === "project" && req.user.role === "project_manager") {
        const ids = JSON.parse(req.user.project_ids);
        ids.push(record.id);
        db.prepare("UPDATE users SET project_ids=? WHERE id=?").run(
          JSON.stringify(ids),
          req.user.id,
        );
      }
      audit(db, req.user, record, kind + " created", {
        label: data.title || data.name || data.caption,
      });
      db.exec("COMMIT");
      req.uploadedPhotos = [];
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    if (account) res.set("Cache-Control", "no-store");
    res.status(201).json({
      ...safeRecord(record),
      ...(account
        ? {
            account: {
              email: account.email,
              temporary_password: account.temporary_password,
            },
          }
        : {}),
    });
  });
  app.patch("/api/records/:id", (req, res) => {
    const r = scoped(req, req.params.id);
    if (
      ![
        "project",
        "task",
        "report",
        "request",
        "camera",
        "worker",
        "equipment",
      ].includes(r.kind)
    )
      fail(400, "This record is immutable.");
    allow(req.user, permissions[r.kind]);
    if (r.kind === "camera" && !features(req.user).cameras)
      fail(403, "This module is disabled.");
    if (r.kind === "report" && !["draft", "rejected"].includes(r.status))
      fail(409, "Only draft or rejected reports can be edited.");
    if (r.kind === "report" && r.created_by !== req.user.id)
      fail(403, "Only the report author can edit it.");
    if (r.kind === "request" && !["new", "accepted"].includes(r.status))
      fail(409, "Approved purchase request contents cannot be changed.");
    const data = schemas[r.kind].parse(req.body.data);
    if (r.kind === "project") data.code = r.data.code;
    if (
      r.kind === "worker" &&
      r.data.user_id &&
      (data.user_id !== r.data.user_id ||
        data.email.toLowerCase() !== (r.data.email || "").toLowerCase())
    )
      fail(409, "Manage the linked account separately from the worker profile.");
    if (["worker", "equipment"].includes(r.kind)) {
      const uid = data.user_id || data.operator_id;
      if (uid) {
        const u = db
          .prepare("SELECT * FROM users WHERE id=? AND company_id=?")
          .get(uid, req.user.company_id);
        if (
          !u ||
          u.disabled ||
          !canProject(u, r.project_id) ||
          (r.kind === "equipment" && u.role !== "operator")
        )
          fail(400, "Assigned user must belong to this project.");
      }
      const active = db
        .prepare(
          "SELECT id FROM records WHERE company_id=? AND status='on_site' AND ((kind='equipmentSession' AND json_extract(data,'$.equipment_id')=?) OR (kind='attendance' AND json_extract(data,'$.worker_id')=?))",
        )
        .get(req.user.company_id, r.id, r.id);
      if (
        active &&
        (data.user_id !== r.data.user_id ||
          data.operator_id !== r.data.operator_id)
      )
        fail(409, "Close the active session before changing the assignment.");
    }
    // AI provenance stays attached to immutable original input and analysis records.
    if (r.kind === "report") {
      if (data.raw_text !== r.data.raw_text)
        fail(
          400,
          "Original notes are immutable. Create a new report for different notes.",
        );
      Object.assign(data, {
        analysis_id: r.data.analysis_id,
        ai_result: r.data.ai_result,
        ai_provider: r.data.ai_provider,
      });
    }
    const nextStatus =
      r.kind === "task"
        ? data.progress === 100
          ? "completed"
          : "active"
        : r.kind === "project"
        ? data.progress === 100
          ? "completed"
          : data.progress < data.planned
            ? "at_risk"
            : "on_track"
        : r.status;
    res.json(update(req, r, data, nextStatus, r.kind + " updated"));
  });
  app.post("/api/records/:id/status", (req, res) => {
    const r = scoped(req, req.params.id),
      status = z.string().parse(req.body.status);
    if (r.kind === "request") {
      if (!transitions[r.status]?.includes(status))
        fail(409, "That procurement transition is not allowed.");
      if (status === "approved") allow(req.user, managers);
      else if (status === "closed")
        allow(req.user, [...managers, "foreman", "procurement"]);
      else allow(req.user, [...managers, "procurement"]);
    } else if (r.kind === "report") {
      const valid = {
        draft: ["submitted"],
        submitted: ["approved", "rejected"],
        rejected: ["submitted"],
        approved: [],
      };
      if (!valid[r.status]?.includes(status))
        fail(409, "That report transition is not allowed.");
      if (status === "submitted") {
        allow(req.user, ["foreman"]);
        if (r.created_by !== req.user.id)
          fail(403, "Only the author can submit this report.");
      } else allow(req.user, ["director"]);
    } else fail(400, "Status changes are not supported for this record.");
    const data = { ...r.data };
    if (status === "approved") {
      data.approved_by = req.user.id;
      data.approved_at = new Date().toISOString();
    }
    if (status === "rejected")
      data.rejection_reason = name.parse(req.body.reason);
    res.json(update(req, r, data, status, r.kind + " " + status));
  });
  async function evidence(req) {
    if (!req.body.data_url) fail(400, "A photo is required for this action.");
    const image = await normalizePhoto(req.body.data_url);
    const stored = await photoStore.put(req.user.company_id, image);
    req.uploadedPhotos = [stored];
    return {
      ...stored,
      received_at: new Date().toISOString(),
      captured_by: req.user.id,
    };
  }
  async function sendPhoto(req, res, photo) {
    if (!photo) fail(404, "Record not found.");
    const { bytes, mime } = await photoStore.read(photo, req.user.company_id);
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.type(mime).send(bytes);
  }
  app.get("/api/evidence/:id/:key", async (req, res) => {
    const r = scoped(req, req.params.id);
    if (
      !["check_in_evidence", "check_out_evidence", "evidence"].includes(
        req.params.key,
      )
    )
      fail(404, "Record not found.");
    await sendPhoto(req, res, r.data[req.params.key]);
  });
  app.post("/api/attendance", async (req, res) => {
    allow(req.user, [...managers, "foreman", "operator"]);
    const worker = scoped(req, z.string().parse(req.body.worker_id), "worker");
    if (req.user.role === "operator" && worker.data.user_id !== req.user.id)
      fail(403, "Operators can only check themselves in or out.");
    const active = db
      .prepare(
        "SELECT * FROM records WHERE company_id=? AND kind='attendance' AND status='on_site' AND json_extract(data,'$.worker_id')=?",
      )
      .get(req.user.company_id, worker.id);
    if (req.body.action === "check_in") {
      if (active) fail(409, "This worker is already checked in.");
      const proof = await evidence(req);
      if (
        db
          .prepare(
            "SELECT id FROM records WHERE company_id=? AND kind='attendance' AND status='on_site' AND json_extract(data,'$.worker_id')=?",
          )
          .get(req.user.company_id, worker.id)
      )
        fail(409, "This worker is already checked in.");
      let r;
      db.exec("BEGIN IMMEDIATE");
      try {
        r = insertRecord(
          db,
          req.user,
          "attendance",
          worker.project_id,
          {
            worker_id: worker.id,
            check_in_evidence: proof,
            check_in: new Date().toISOString(),
            check_out: null,
          },
          "on_site",
        );
        audit(db, req.user, r, "Worker checked in", {
          label: worker.data.name,
        });
        db.exec("COMMIT");
        req.uploadedPhotos = [];
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      res.status(201).json(safeRecord(r));
    } else if (req.body.action === "check_out") {
      if (!active) fail(409, "No open attendance record.");
      const proof = await evidence(req);
      const r = decode(active);
      req.body.version = r.version;
      let result;
      db.exec("BEGIN IMMEDIATE");
      try {
        result = update(
          req,
          r,
          {
            ...r.data,
            check_out: new Date().toISOString(),
            check_out_evidence: proof,
          },
          "checked_out",
          "Worker checked out",
        );
        db.exec("COMMIT");
        req.uploadedPhotos = [];
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      res.json(result);
    } else fail(400, "Choose check_in or check_out.");
  });
  app.post("/api/equipment-log", (req, res) => {
    allow(req.user, [...managers, "foreman", "operator"]);
    const b = z
      .object({
        equipment_id: name,
        working_hours: z.number().min(0).max(24),
        idle_hours: z.number().min(0).max(24),
        reason: z.string().max(200),
        signature: name,
        date,
      })
      .parse(req.body);
    if (b.working_hours + b.idle_hours > 24)
      fail(400, "Working and idle hours cannot exceed 24 hours.");
    if (b.idle_hours > 0 && !b.reason.trim())
      fail(400, "A downtime reason is required.");
    const e = scoped(req, b.equipment_id, "equipment");
    if (req.user.role === "operator" && e.data.operator_id !== req.user.id)
      fail(403, "Only the assigned operator may log this equipment.");
    const existing = db
      .prepare(
        "SELECT id FROM records WHERE company_id=? AND kind='equipmentLog' AND json_extract(data,'$.equipment_id')=? AND json_extract(data,'$.date')=?",
      )
      .get(req.user.company_id, e.id, b.date);
    if (existing)
      fail(409, "A log already exists for this equipment and date.");
    const r = insertRecord(
      db,
      req.user,
      "equipmentLog",
      e.project_id,
      b,
      b.idle_hours ? "idle" : "working",
    );
    audit(db, req.user, r, "Equipment logged", { label: e.data.name });
    res.status(201).json(r);
  });
  app.post("/api/equipment/:id/check", async (req, res) => {
    allow(req.user, [...managers, "foreman", "operator"]);
    const e = scoped(req, req.params.id, "equipment");
    if (req.user.role === "operator" && e.data.operator_id !== req.user.id)
      fail(403, "Only the assigned operator may check this equipment.");
    const action = z
      .enum(["check_in", "start", "pause", "resume", "stop", "check_out"])
      .parse(req.body.action);
    const signature = name.parse(req.body.signature);
    const reason = action === "pause" ? name.parse(req.body.reason) : "";
    const proof = await evidence(req);
    // Re-read after image validation, then commit the transition and evidence atomically.
    db.exec("BEGIN IMMEDIATE");
    try {
      const active = decode(
        db
          .prepare(
            "SELECT * FROM records WHERE company_id=? AND kind='equipmentSession' AND status='on_site' AND json_extract(data,'$.equipment_id')=?",
          )
          .get(req.user.company_id, e.id),
      );
      const now = new Date().toISOString();
      let session;
      if (action === "check_in") {
        if (active) fail(409, "Equipment is already on site.");
        session = insertRecord(
          db,
          req.user,
          "equipmentSession",
          e.project_id,
          {
            equipment_id: e.id,
            check_in: now,
            check_out: null,
            signature,
            state: "arrived",
            state_since: now,
            working_seconds: 0,
            idle_seconds: 0,
            check_in_evidence: proof,
          },
          "on_site",
        );
      } else {
        if (!active) fail(409, "No open equipment session.");
        const state = active.data.state || "arrived";
        const allowed = {
          arrived: ["start", "check_out"],
          working: ["pause", "stop"],
          paused: ["resume", "stop"],
          stopped: ["start", "check_out"],
        };
        if (!allowed[state]?.includes(action))
          fail(409, "Invalid equipment transition. Refresh the session.");
        const elapsed = Math.max(
          0,
          (Date.parse(now) -
            Date.parse(active.data.state_since || active.data.check_in)) /
            1000,
        );
        const data = {
          ...active.data,
          state: {
            start: "working",
            pause: "paused",
            resume: "working",
            stop: "stopped",
            check_out: "departed",
          }[action],
          state_since: now,
          working_seconds:
            (active.data.working_seconds || 0) +
            (state === "working" ? elapsed : 0),
          idle_seconds:
            (active.data.idle_seconds || 0) +
            (state === "paused" ? elapsed : 0),
        };
        if (action === "check_out")
          Object.assign(data, {
            check_out: now,
            checkout_signature: signature,
            check_out_evidence: proof,
          });
        req.body.version = active.version;
        session = update(
          req,
          active,
          data,
          action === "check_out" ? "checked_out" : "on_site",
          "Equipment " + action,
        );
      }
      const event = insertRecord(
        db,
        req.user,
        "equipmentEvent",
        e.project_id,
        {
          equipment_id: e.id,
          session_id: session.id,
          action,
          reason,
          signature,
          occurred_at: now,
          evidence: proof,
        },
        action,
      );
      audit(db, req.user, event, "Equipment " + action, {
        label: e.data.name,
        reason,
        session_id: session.id,
      });
      db.exec("COMMIT");
      req.uploadedPhotos = [];
      res.status(action === "check_in" ? 201 : 200).json(safeRecord(session));
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
  app.post("/api/ai/improve", async (req, res) => {
    allow(req.user, ["foreman"]);
    if (!features(req.user).assistant) fail(403, "This module is disabled.");
    throttle(req.user.id + "ai", 20, 3600000);
    const b = z
      .object({
        project_id: name,
        raw_text: text.min(5),
        context: z
          .object({
            workers: z.number().int().min(0).max(100000).optional(),
            equipment: text.optional(),
            weather: text.optional(),
          })
          .default({}),
      })
      .parse(req.body);
    scoped(req, b.project_id, "project");
    const generated = await improveReport(b.raw_text, b.context, req.language);
    const record = insertRecord(
      db,
      req.user,
      "analysis",
      b.project_id,
      { original: b.raw_text, language: req.language, ...generated },
      "pending_review",
    );
    audit(db, req.user, record, "Report draft generated");
    res.json({ id: record.id, ...generated });
  });
  app.get("/api/photos/:id", async (req, res) => {
    const r = scoped(req, req.params.id, "photo");
    if (!r.data.original && !r.data.storage)
      fail(404, "Original not available for this sample.");
    await sendPhoto(req, res, r.data);
  });
  app.get("/api/export/:format", async (req, res) => {
    const format = z.enum(["xlsx", "pdf"]).parse(req.params.format);
    const kind = z
      .enum([
        "project",
        "report",
        "request",
        "attendance",
        "equipmentLog",
        "equipmentSession",
        "journal",
      ])
      .parse(req.query.kind || "report");
    if (req.user.role === "procurement" && kind !== "request")
      fail(403, "Your role does not have permission for this action.");
    if (req.user.role === "worker" && kind !== "attendance")
      fail(403, "Your role does not have permission for this action.");
    if (
      req.user.role === "operator" &&
      !["attendance", "equipmentLog", "equipmentSession"].includes(kind)
    )
      fail(403, "Your role does not have permission for this action.");
    let records = all(req.user);
    if (req.query.project_id) {
      scoped(req, req.query.project_id, "project");
      records = records.filter(
        (r) =>
          r.project_id === req.query.project_id ||
          r.id === req.query.project_id,
      );
    }
    const selected = records.filter(
      (r) => r.kind === kind && (!req.query.id || r.id === req.query.id),
    );
    const company = db
      .prepare("SELECT * FROM companies WHERE id=?")
      .get(req.user.company_id);
    if (kind === "journal") {
      if (!req.query.project_id) fail(400, "Choose a project for the production journal.");
      const project = scoped(req, req.query.project_id, "project");
      await exportProductionJournal(
        res,
        format,
        records.filter((record) => record.kind === "report" && record.status === "approved" && record.project_id === project.id),
        company,
        project.data.name,
        normalizeLanguage(req.query.lang || req.language),
      );
      return;
    }
    await exportRecords(
      res,
      format,
      kind,
      selected.map((r) => ({
        ...r,
        data: {
          ...r.data,
          ...(r.data.approved_by
            ? {
                approved_by:
                  db
                    .prepare(
                      "SELECT name FROM users WHERE id=? AND company_id=?",
                    )
                    .get(r.data.approved_by, req.user.company_id)?.name ||
                  r.data.approved_by,
              }
            : {}),
        },
      })),
      company,
      all(req.user),
      normalizeLanguage(req.query.lang || req.language),
      (photo) => photoStore.read(photo, req.user.company_id),
    );
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Endpoint not found." }),
  );
  app.use(async (error, req, res, _next) => {
    for (const photo of req.uploadedPhotos || []) {
      try {
        await photoStore.remove(photo);
      } catch {
        console.error("Failed to clean an uncommitted photo upload.");
      }
    }
    if (res.headersSent) return;
    if (error instanceof ZodError)
      return res.status(400).json({
        error: error.issues
          .map((i) => {
            const caption = String(i.path.at(-1) || "Value")
              .replaceAll("_", " ")
              .replace(/^./, (c) => c.toUpperCase());
            const message =
              i.code === "too_small"
                ? translate(req.language, "Minimum: {value}.", {
                    value: i.minimum,
                  })
                : i.code === "too_big"
                  ? translate(req.language, "Maximum: {value}.", {
                      value: i.maximum,
                    })
                  : i.code === "invalid_format" && i.format === "date"
                    ? translate(
                        req.language,
                        "Use a date in YYYY-MM-DD format.",
                      )
                    : i.code === "invalid_format" && i.format === "email"
                      ? translate(req.language, "Enter a valid email address.")
                      : i.code === "custom"
                        ? translate(req.language, i.message)
                        : translate(req.language, "Invalid value.");
            return `${translate(req.language, caption)}: ${message}`;
          })
          .join("; "),
      });
    if (error.status)
      return res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });
  return app;
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const production = process.argv.includes("--production");
  const demo = process.env.DEMO_MODE
    ? process.env.DEMO_MODE === "true"
    : !production;
  if (production && demo)
    throw new Error("Demo mode is forbidden in production.");
  if (production && !process.env.DB_PATH)
    throw new Error(
      "Set DB_PATH to a database on persistent storage before starting production.",
    );
  if (production && process.env.COOKIE_SECURE !== "true")
    throw new Error(
      "Production requires COOKIE_SECURE=true and an HTTPS reverse proxy.",
    );
  const db = openDatabase(process.env.DB_PATH || "data/siteflow.db", demo);
  if (
    production &&
    db
      .prepare(
        "SELECT id FROM users WHERE email LIKE '%@siteflow.demo' LIMIT 1",
      )
      .get()
  ) {
    db.close();
    throw new Error(
      "A demo database cannot be used for production. Configure a clean persistent DB_PATH.",
    );
  }
  const app = createApp({ db, demo });
  if (production) {
    app.use(express.static("dist"));
    app.get("/{*splat}", (_req, res) =>
      res.sendFile(resolve("dist/index.html")),
    );
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: { port: (Number(process.env.PORT) || 4173) + 1 },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT) || 4173;
  const server = app.listen(port, process.env.HOST || "127.0.0.1", () =>
    console.log(
      `Siteflow ready at http://127.0.0.1:${port} (${demo ? "demo enabled" : "demo disabled"})`,
    ),
  );
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
