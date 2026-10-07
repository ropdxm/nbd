import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  randomUUID,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export const roles = [
  "director",
  "project_manager",
  "foreman",
  "procurement",
  "operator",
  "worker",
  "admin",
  "it",
];
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Qyzylorda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(
    scryptSync(password, salt, 64),
    Buffer.from(hash, "hex"),
  );
}
export function openDatabase(file = "data/siteflow.db", demo = true) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#1b3933', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL, project_ids TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), project_id TEXT, kind TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS records_scope ON records(company_id, kind, project_id);
    CREATE TABLE IF NOT EXISTS company_settings (company_id TEXT PRIMARY KEY REFERENCES companies(id), cameras INTEGER NOT NULL DEFAULT 1, assistant INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT, user_id TEXT NOT NULL, record_id TEXT NOT NULL, action TEXT NOT NULL, created_at TEXT NOT NULL, details TEXT NOT NULL);
  `);
  if (
    !db
      .prepare("PRAGMA table_info(users)")
      .all()
      .some((c) => c.name === "disabled")
  )
    db.exec("ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0");
  if (
    !db
      .prepare("PRAGMA table_info(users)")
      .all()
      .some((c) => c.name === "must_change_password")
  )
    db.exec(
      "ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
    );
  if (demo && !db.prepare("SELECT id FROM companies LIMIT 1").get()) {
    db.exec("BEGIN");
    try {
      seed(db);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  if (
    demo &&
    db.prepare("SELECT id FROM companies WHERE id='company-atlas'").get() &&
    !db.prepare("SELECT id FROM users WHERE email='it@siteflow.demo'").get()
  ) {
    db.prepare(
      "INSERT INTO users (id,company_id,name,email,password,role,project_ids,created_at) VALUES (?,?,?,?,?,?,?,?)",
    ).run(
      "user-it",
      "company-atlas",
      "IT Administrator",
      "it@siteflow.demo",
      passwordHash("Siteflow2026!"),
      "it",
      "[]",
      new Date().toISOString(),
    );
  }
  return db;
}
export function decode(row) {
  return row ? { ...row, data: JSON.parse(row.data) } : null;
}
export function insertRecord(
  db,
  user,
  kind,
  project_id,
  data,
  status = "active",
  id = randomUUID(),
  created_at = new Date().toISOString(),
) {
  db.prepare(
    "INSERT INTO records (id,company_id,project_id,kind,created_by,created_at,updated_at,status,data) VALUES (?,?,?,?,?,?,?,?,?)",
  ).run(
    id,
    user.company_id,
    project_id,
    kind,
    user.id,
    created_at,
    created_at,
    status,
    JSON.stringify(data),
  );
  return decode(db.prepare("SELECT * FROM records WHERE id=?").get(id));
}
export function audit(db, user, record, action, details = {}) {
  db.prepare("INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)").run(
    randomUUID(),
    user.company_id,
    record.project_id || null,
    user.id,
    record.id,
    action,
    new Date().toISOString(),
    JSON.stringify(details),
  );
}
export function seed(db) {
  const now = new Date().toISOString();
  const day = today();
  db.prepare("INSERT INTO companies VALUES (?,?,?,?)").run(
    "company-atlas",
    "Atlas Construction",
    "#1b3933",
    now,
  );
  const identities = [
    ["director", "Alex Morgan"],
    ["project_manager", "Dana Sadykova"],
    ["foreman", "Arman Bekov"],
    ["procurement", "Sara Kim"],
    ["operator", "Timur Askar"],
    ["admin", "System Admin"],
    ["it", "IT Administrator"],
  ];
  const password = passwordHash("Siteflow2026!");
  for (const [role, name] of identities)
    db.prepare(
      "INSERT INTO users (id,company_id,name,email,password,role,project_ids,created_at) VALUES (?,?,?,?,?,?,?,?)",
    ).run(
      "user-" + role,
      "company-atlas",
      name,
      role + "@siteflow.demo",
      password,
      role,
      JSON.stringify(["p1", "p2", "p3", "p4"]),
      now,
    );
  const user = { id: "user-director", company_id: "company-atlas" };
  const add = (kind, p, data, status, id, at) =>
    insertRecord(db, user, kind, p, data, status, id, at);
  const projects = [
    {
      id: "p1",
      name: "Riverside Residence",
      location: "Almaty · Bostandyk district",
      code: "RVR",
      progress: 68,
      planned: 72,
      status: "at_risk",
      manager: "Dana Sadykova",
      end_date: "2026-12-20",
      budget: 240000000,
      description:
        "A new perspective on city living. Two residential towers, shared gardens, and underground parking.",
      image:
        "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: "p2",
      name: "Northgate Business Center",
      location: "Astana · Yesil district",
      code: "NGC",
      progress: 42,
      planned: 40,
      status: "on_track",
      manager: "Alex Morgan",
      end_date: "2027-03-15",
      budget: 380000000,
      description:
        "A modern business campus with flexible workspaces and a landscaped public plaza.",
      image:
        "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: "p3",
      name: "East Industrial Park",
      location: "Shymkent · Industrial zone",
      code: "EIP",
      progress: 85,
      planned: 83,
      status: "on_track",
      manager: "Dana Sadykova",
      end_date: "2026-11-05",
      budget: 160000000,
      description:
        "Logistics and manufacturing facilities connecting the region to new opportunities.",
      image:
        "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: "p4",
      name: "Greenfield School",
      location: "Almaty · Nauryzbay district",
      code: "GFS",
      progress: 100,
      planned: 100,
      status: "completed",
      manager: "Alex Morgan",
      end_date: "2026-09-01",
      budget: 120000000,
      description:
        "Learning spaces for the next generation. Completed and handed over to the community.",
      image:
        "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=85",
    },
  ];
  projects.forEach(({ id, status, ...data }) =>
    add("project", null, data, status, id),
  );
  const names = [
    "Daniyar Akhmet",
    "Timur Askar",
    "Ivan Petrov",
    "Alina Sokolova",
    "Nurlan Omar",
    "Erik Sapar",
    "Maksim Volkov",
    "Ruslan Baitas",
    "Serik Ali",
    "Denis Kim",
    "Aidar Esen",
    "Murat Ilyas",
    "Olga Pavlova",
    "Dias Asan",
    "Viktor Lee",
    "Sanzhar Nur",
  ];
  names.forEach((name, i) => {
    const project = "p" + ((i % 3) + 1);
    add(
      "worker",
      project,
      {
        name,
        trade: [
          "Electrician",
          "Equipment operator",
          "Concrete specialist",
          "Site engineer",
        ][i % 4],
        phone: "+7 700 100 " + String(i).padStart(4, "0"),
        user_id: i === 1 ? "user-operator" : null,
      },
      "active",
      "w" + i,
    );
    if (i < 13)
      add(
        "attendance",
        project,
        {
          worker_id: "w" + i,
          check_in: day + "T03:00:00.000Z",
          check_out: null,
        },
        "on_site",
        "a" + i,
      );
  });
  const equipment = [
    ["Tower crane TC-01", "Tower crane", "p1", 3, 4, "No prepared work front"],
    ["Excavator EX-02", "Excavator", "p2", 6, 0, ""],
    ["Concrete pump CP-01", "Concrete pump", "p1", 5, 1, "No material"],
    ["Mobile crane MC-03", "Mobile crane", "p3", 7, 0, ""],
    ["Loader LD-02", "Wheel loader", "p2", 6, 0, ""],
    ["Generator GN-04", "Generator", "p3", 8, 0, ""],
  ];
  equipment.forEach(([name, type, project, work, idle, reason], i) => {
    add(
      "equipment",
      project,
      {
        name,
        type,
        plate: "KZ " + (101 + i) + " AB",
        operator: "Timur Askar",
        operator_id: "user-operator",
      },
      "active",
      "e" + i,
    );
    add(
      "equipmentLog",
      project,
      {
        equipment_id: "e" + i,
        date: day,
        check_in: day + "T03:00:00.000Z",
        check_out: null,
        working_hours: work,
        idle_hours: idle,
        reason,
        signature: "Timur Askar",
      },
      idle ? "idle" : "working",
      "el" + i,
    );
  });
  const requests = [
    [
      "Cable trays, 200 × 100 mm",
      "p1",
      "critical",
      "new",
      120,
      "m",
      "2026-09-23",
    ],
    ["Concrete C30/37", "p2", "urgent", "approved", 40, "m³", "2026-09-24"],
    [
      "Safety harnesses",
      "p3",
      "normal",
      "in_delivery",
      12,
      "pcs",
      "2026-09-24",
    ],
    [
      "Power cable VVGng 5×16",
      "p1",
      "urgent",
      "in_procurement",
      500,
      "m",
      "2026-09-22",
    ],
    ["Diesel fuel", "p2", "normal", "purchased", 800, "L", "2026-09-25"],
    [
      "Steel reinforcement Ø16",
      "p1",
      "normal",
      "delivered",
      5,
      "t",
      "2026-09-21",
    ],
    ["Angle grinder discs", "p3", "normal", "closed", 30, "pcs", "2026-09-20"],
    [
      "Mobile crane rental",
      "p1",
      "urgent",
      "accepted",
      2,
      "days",
      "2026-09-24",
    ],
  ];
  requests.forEach(
    ([title, p, priority, status, quantity, unit, deadline], i) =>
      add(
        "request",
        p,
        {
          title,
          category: i === 4 ? "fuel" : i === 7 ? "equipment" : "material",
          priority,
          quantity,
          unit,
          deadline,
          description:
            i === 0
              ? "Required for the level 4 electrical installation. Current stock is depleted."
              : "Site team request. Please confirm availability and delivery.",
          responsible: "Sara Kim",
        },
        status,
        "r" + i,
      ),
  );
  add(
    "report",
    "p1",
    {
      date: day,
      zone: "Tower A · Level 4",
      title: "Electrical installation & structural works",
      raw_text:
        "Installed 100 m cable trays. 6 workers on site. Tower crane worked 3 hours. Work front not ready; 4 hours idle. Cable tray stock is depleted.",
      completed:
        "Installed 100 m of cable trays on level 4. Continued reinforcement works on the east wing.",
      workers: 6,
      equipment: "Tower crane TC-01",
      materials: "Cable trays: 100 m; reinforcement: 0.8 t",
      problems:
        "Cable tray shortage. Tower crane idle for 4 hours due to an unprepared work front.",
      weather: "Clear, 22°C",
      signature: "Arman Bekov",
      approved_by: null,
      approved_at: null,
    },
    "submitted",
    "dr1",
  );
  add(
    "report",
    "p2",
    {
      date: day,
      zone: "Block B · Ground floor",
      title: "Foundation and concrete works",
      raw_text:
        "Completed concrete pouring in zone B. 5 workers, excavator worked 6 hours.",
      completed:
        "Completed foundation preparation and concrete pouring in zone B.",
      workers: 5,
      equipment: "Excavator EX-02",
      materials: "Concrete: 20 m³",
      problems: "",
      weather: "Cloudy, 18°C",
      signature: "Dana Sadykova",
      approved_by: "user-director",
      approved_at: now,
    },
    "approved",
    "dr2",
  );
  add(
    "report",
    "p3",
    {
      date: day,
      zone: "Warehouse 02",
      title: "Roofing and finishing works",
      raw_text: "Roof panel installation continued. 4 workers.",
      completed:
        "Roof panel installation in warehouse 02. Internal finishing progressed.",
      workers: 4,
      equipment: "Mobile crane MC-03",
      materials: "Roof panels: 24 pcs",
      problems: "",
      weather: "Clear, 26°C",
      signature: "Arman Bekov",
    },
    "draft",
    "dr3",
  );
  for (let d = 1; d < 7; d++) {
    const date = new Date(day + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() - d);
    const past = date.toISOString().slice(0, 10);
    for (let i = 0; i < 9 + (d % 5); i++)
      add(
        "attendance",
        "p" + ((i % 3) + 1),
        {
          worker_id: "w" + i,
          check_in: past + "T03:00:00Z",
          check_out: past + "T12:00:00Z",
        },
        "checked_out",
      );
  }
  ["Entrance", "Tower crane zone", "Material warehouse"].forEach((name, i) =>
    add(
      "camera",
      "p" + ((i % 2) + 1),
      {
        name,
        url: "",
        zone: name,
        provider: "NVR",
        description: "Add your secure NVR link to connect this camera.",
      },
      "not_connected",
      "c" + i,
    ),
  );
  const photos = [
    ["p1", "Structural works · Tower A", "after", projects[0].image],
    ["p2", "Business center · South elevation", "during", projects[1].image],
    ["p3", "Industrial park · Steel works", "during", projects[2].image],
  ];
  photos.forEach(([p, caption, stage, url], i) =>
    add(
      "photo",
      p,
      { caption, stage, url, sample: true, report_id: null },
      "active",
      "ph" + i,
    ),
  );
  audit(db, user, { id: "dr1", project_id: "p1" }, "Report submitted", {
    label: "Arman submitted the Riverside daily report",
  });
  audit(db, user, { id: "r0", project_id: "p1" }, "Request created", {
    label: "Critical request: cable trays for Riverside",
  });
  audit(db, user, { id: "r2", project_id: "p3" }, "Delivery updated", {
    label: "Safety harnesses are on their way to East Industrial Park",
  });
}
