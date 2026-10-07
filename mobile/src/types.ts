import { formatDate, formatTime } from "../../shared/messages";
import { t, getLanguage, getLocale } from "./i18n";
export type Role =
  | "director"
  | "project_manager"
  | "foreman"
  | "procurement"
  | "operator"
  | "worker"
  | "admin"
  | "it";
export interface User {
  id: string;
  name: string;
  email: string;
  company_id: string;
  role: Role;
  project_ids: string[];
  must_change_password?: boolean;
}
export interface SiteRecord {
  account?: { email: string; temporary_password: string };
  id: string;
  kind: string;
  project_id: string | null;
  company_id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  status: string;
  version: number;
  data: Record<string, any>;
}
export interface Workspace {
  features?: { cameras: boolean; assistant: boolean };
  user: User;
  company: { id: string; name: string; color: string };
  records: SiteRecord[];
  ai: string;
  demo: boolean;
  activity: {
    id: string;
    action: string;
    created_at: string;
    user_name: string;
  }[];
}
export const managers: Role[] = ["director", "admin", "project_manager"];
export const roles: Role[] = [
  "director",
  "project_manager",
  "foreman",
  "procurement",
  "operator",
  "worker",
  "admin",
  "it",
];
export const can = (role: Role, kind: string) =>
  (
    ({
      project: managers,
      report: ["foreman"],
      task: ["director", "project_manager"],
      request: [...managers, "foreman", "procurement"],
      worker: [...managers, "foreman"],
      equipment: managers,
      camera: managers,
      photo: [...managers, "foreman", "operator"],
      attendance: [...managers, "foreman", "operator"],
      equipmentLog: [...managers, "foreman", "operator"],
    }) as Record<string, string[]>
  )[kind]?.includes(role) || false;
export const label = (s = "") =>
  t(
    s
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replaceAll("_", " ")
      .replace(/^./, (c) => c.toUpperCase()),
  );
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Qyzylorda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const shortDate = (value: string) => formatDate(value, getLanguage());
export const time = (value: string) => formatTime(value);
export const flow: Record<string, string[]> = {
  new: ["accepted", "rejected"],
  accepted: ["approved", "rejected"],
  approved: ["in_procurement", "rejected"],
  in_procurement: ["purchased"],
  purchased: ["in_delivery"],
  in_delivery: ["delivered"],
  delivered: ["closed"],
};
export function allowedTransitions(r: SiteRecord, user: User): string[] {
  const manager = managers.includes(user.role);
  if (r.kind === "report") {
    if (r.status === "submitted")
      return user.role === "director" ? ["approved", "rejected"] : [];
    if (
      ["draft", "rejected"].includes(r.status) &&
      can(user.role, "report") &&
      r.created_by === user.id
    )
      return ["submitted"];
    return [];
  }
  if (r.kind !== "request") return [];
  return (flow[r.status] || []).filter((s) =>
    s === "approved"
      ? manager
      : manager ||
        user.role === "procurement" ||
        (s === "closed" && user.role === "foreman"),
  );
}

export function pageAllowed(role: Role, page: string) {
  if (role === "procurement")
    return ["procurement", "requests", "settings", "more"].includes(page);
  if (role === "operator")
    return ["equipment", "workforce", "workers", "settings", "more"].includes(
      page,
    );
  if (role === "worker")
    return ["workers", "workforce", "settings", "more"].includes(page);
  if (role === "it") return ["activity", "settings", "more"].includes(page);
  return true;
}
export function equipmentActions(state?: string): string[] {
  return (
    (
      {
        arrived: ["start", "check_out"],
        working: ["pause", "stop"],
        paused: ["resume", "stop"],
        stopped: ["start", "check_out"],
      } as Record<string, string[]>
    )[state || "arrived"] || []
  );
}

export function sessionHours(session: SiteRecord) {
  const d = session.data;
  const elapsed =
    session.status === "on_site"
      ? Math.max(
          0,
          (Date.now() - Date.parse(d.state_since || d.check_in)) / 1000,
        )
      : 0;
  return {
    worked: (
      (Number(d.working_seconds || 0) + (d.state === "working" ? elapsed : 0)) /
      3600
    ).toFixed(2),
    idle: (
      (Number(d.idle_seconds || 0) + (d.state === "paused" ? elapsed : 0)) /
      3600
    ).toFixed(2),
  };
}
