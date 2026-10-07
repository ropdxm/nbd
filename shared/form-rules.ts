export const occupations = [
  "General worker",
  "Concrete worker",
  "Bricklayer",
  "Electrician",
  "Plumber",
  "Welder",
  "Carpenter",
  "Painter",
  "Equipment operator",
  "Driver",
];
export const weatherStates = [
  "Clear sky",
  "Cloudy",
  "Rain",
  "Snow",
  "Wind",
  "Fog",
  "Smog",
  "Thunderstorm",
];
export const numericRules: Record<
  string,
  { min: number; max: number; integer?: boolean; decimals?: number }
> = {
  progress: { min: 0, max: 100 },
  planned: { min: 0, max: 100 },
  budget: { min: 0, max: 1e12, decimals: 2 },
  workers: { min: 0, max: 100000, integer: true },
  quantity: { min: 0.01, max: 1e9 },
  working_hours: { min: 0, max: 24 },
  idle_hours: { min: 0, max: 24 },
};
const numberFields: Record<string, string[]> = {
  project: ["progress", "planned", "budget"],
  task: ["progress"],
  report: ["workers"],
  request: ["quantity"],
  equipmentLog: ["working_hours", "idle_hours"],
};
export const requiredFields: Record<string, string[]> = {
  project: ["name", "location", "manager", "end_date"],
  task: ["title", "start_date", "end_date"],
  worker: ["name", "trade"],
  equipment: ["name", "type", "operator"],
  report: ["title", "date", "zone", "raw_text", "signature"],
  request: [
    "title",
    "category",
    "priority",
    "quantity",
    "unit",
    "deadline",
    "responsible",
  ],
  camera: ["name", "zone", "url"],
  photo: ["caption", "stage", "data_url"],
  comment: ["body"],
  reject: ["reason"],
  equipmentLog: [
    "equipment_id",
    "date",
    "working_hours",
    "idle_hours",
    "signature",
  ],
  equipmentCheck: ["action", "signature", "data_url"],
  attendance: ["data_url"],
};
export function isRequiredField(
  kind: string,
  key: string,
  values: Record<string, any> = {},
) {
  if (key === "project_id")
    return [
      "worker",
      "task",
      "equipment",
      "report",
      "request",
      "camera",
      "photo",
    ].includes(kind);
  if (key === "reason")
    return (
      kind === "reject" ||
      (kind === "equipmentLog" && Number(values.idle_hours) > 0) ||
      (kind === "equipmentCheck" && values.action === "pause")
    );
  return (requiredFields[kind] || []).includes(key);
}
export const fieldLimit = (key: string) =>
  ({
    phone: 40,
    weather: 120,
    unit: 30,
    plate: 40,
    provider: 80,
    reason: 200,
    url: 2048,
    code: 8,
  })[key] ??
  ([
    "description",
    "raw_text",
    "completed",
    "equipment",
    "materials",
    "problems",
    "body",
    "reason",
  ].includes(key)
    ? 10000
    : 180);
export const normalizePhone = (value: string) => value.replace(/[\s().-]/g, "");
export const validPhone = (value: string) =>
  !value || /^\+[1-9]\d{7,14}$/.test(normalizePhone(value));
export function prepareForm(kind: string, input: Record<string, any>) {
  const data = { ...input };
  const fail = (key: string, message: string): never => {
    throw Object.assign(new Error(message), { field: key });
  };
  if (
    isRequiredField(kind, "project_id") &&
    !String(data.project_id || "").trim()
  )
    fail("project_id", "Choose a project first.");
  for (const key of requiredFields[kind] || [])
    if (!String(data[key] ?? "").trim()) fail(key, "This field is required.");
  if (kind === "report") {
    const journal = { ...(data.journal || {}) };
    const rawQuantity = String(journal.quantity ?? "").trim().replace(",", ".");
    if (rawQuantity && (!/^(0|[1-9]\d*)(\.\d+)?$/.test(rawQuantity) || Number(rawQuantity) > 1e9))
      fail("quantity", "Enter a valid completed quantity.");
    journal.quantity = rawQuantity ? Number(rawQuantity) : null;
    data.journal = journal;
  }
  if (
    isRequiredField(kind, "reason", data) &&
    !String(data.reason || "").trim()
  )
    fail("reason", "A downtime reason is required.");
  for (const [key, value] of Object.entries(data)) {
    if (
      typeof value === "string" &&
      !["data_url", "preview_uri", "original"].includes(key) &&
      value.length > fieldLimit(key)
    )
      fail(key, "This value is too long.");
  }
  for (const key of numberFields[kind] || []) {
    const raw = String(data[key] ?? "")
      .trim()
      .replace(",", ".");
    const rule = numericRules[key];
    if (!raw && !isRequiredField(kind, key, data)) {
      data[key] = 0;
      continue;
    }
    if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(raw))
      fail(key, "Enter a number without unnecessary leading zeros.");
    const value = Number(raw);
    if (!Number.isFinite(value) || value < rule.min || value > rule.max)
      fail(key, "Value is outside the allowed range.");
    if (rule.integer && !Number.isInteger(value))
      fail(key, "Enter a whole number.");
    if (rule.decimals && (raw.split(".")[1]?.length || 0) > rule.decimals)
      fail(key, "Use at most two decimal places.");
    data[key] = value;
  }
  if (kind === "worker") {
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email)))
      fail("email", "Enter a valid email address.");
    if (!validPhone(String(data.phone || "")))
      fail(
        "phone",
        "Use international phone format, for example +77012345678.",
      );
    data.phone = normalizePhone(String(data.phone || ""));
  }
  for (const key of ["date", "start_date", "end_date", "deadline"])
    if (data[key]) {
      const value = String(data[key]);
      const parsed = new Date(value + "T00:00:00Z");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== value
      )
        fail(key, "Use a valid date in YYYY-MM-DD format.");
    }
  if (kind === "equipmentLog" && data.working_hours + data.idle_hours > 24)
    fail(
      "idle_hours",
      "Working and idle hours cannot exceed 24 hours in total.",
    );
  if (kind === "task" && data.start_date > data.end_date)
    fail("end_date", "Task end date cannot be before its start date.");
  if (
    kind === "equipmentLog" &&
    data.idle_hours > 0 &&
    !String(data.reason || "").trim()
  )
    fail("reason", "A downtime reason is required.");
  if (kind === "camera") {
    try {
      const url = new URL(data.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        throw new Error();
    } catch {
      fail("url", "Use an HTTP(S) link without embedded passwords.");
    }
  }
  if (kind === "report" && !String(data.completed || "").trim())
    data.completed = data.raw_text;
  return data;
}
