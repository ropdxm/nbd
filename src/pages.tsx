import { formatDate } from "../shared/messages";
import {
  t,
  getLanguage,
  getLocale,
  useLanguage,
  setLanguage,
  languages,
} from "./i18n";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Users,
  Truck,
  ClipboardList,
  FileText,
  Sparkles,
  AlertTriangle,
  Check,
  Clock3,
  Plus,
  Camera,
  Video,
  ExternalLink,
  MapPin,
  CalendarDays,
  Download,
  Send,
  CheckCircle2,
  Circle,
  LogIn,
  LogOut,
  Package,
  Upload,
  ImagePlus,
  ShieldCheck,
  Lightbulb,
  ChevronRight,
  Activity as ActivityIcon,
} from "lucide-react";
import {
  api,
  can,
  equipmentActions,
  sessionHours,
  dateToday,
  dayOf,
  flow,
  label,
  managers,
  shortDate,
  time,
  type Page,
  type SiteRecord,
  type Workspace,
} from "./types";
import {
  Avatar,
  Badge,
  Empty,
  Field,
  Notice,
  ProjectCard,
  SectionHead,
  Spinner,
} from "./components";

export interface PageProps {
  workspace: Workspace;
  records: SiteRecord[];
  project: string;
  day: string;
  search: string;
  navigate: (page: Page) => void;
  open: (type: string, record?: SiteRecord, projectId?: string) => void;
  act: (work: () => Promise<unknown>, message: string) => Promise<void>;
}
const byKind = (records: SiteRecord[], kind: string) =>
  records.filter((r) => r.kind === kind);
const matches = (r: SiteRecord, s: string) =>
  !s || JSON.stringify(r.data).toLowerCase().includes(s.toLowerCase());
export function Overview(p: PageProps) {
  const projects = byKind(p.records, "project")
    .filter((r) => r.status !== "completed")
    .sort(
      (a, b) => Number(b.status === "at_risk") - Number(a.status === "at_risk"),
    );
  const workers = byKind(p.records, "attendance").filter(
    (r) => dayOf(r.data.check_in) === p.day,
  );
  const equipment = byKind(p.records, "equipmentLog").filter(
    (r) => r.data.date === p.day,
  );
  const requests = byKind(p.records, "request").filter(
    (r) => !["closed", "rejected"].includes(r.status),
  );
  const urgent = requests
    .filter((r) => r.data.priority !== "normal")
    .sort(
      (a, b) =>
        Number(b.data.priority === "critical") -
          Number(a.data.priority === "critical") ||
        a.data.deadline.localeCompare(b.data.deadline),
    );
  const reports = byKind(p.records, "report").filter(
    (r) => r.data.date === p.day,
  );
  const submittedSites = new Set(
    reports
      .filter((r) => ["submitted", "approved"].includes(r.status))
      .map((r) => r.project_id),
  ).size;
  const idle = equipment.reduce((n, r) => n + r.data.idle_hours, 0);
  const risk = projects.filter((r) => r.status === "at_risk").length;
  const activity = p.workspace.activity
    .filter((a) => !p.project || a.project_id === p.project)
    .slice(0, 3);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(p.day + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() - 6 + i);
    const key = date.toISOString().slice(0, 10);
    return {
      date,
      key,
      count: byKind(p.records, "attendance").filter(
        (r) => dayOf(r.data.check_in) === key,
      ).length,
    };
  });
  const max = Math.max(1, ...week.map((d) => d.count));
  const stats = [
    {
      title: t("Active projects"),
      value: projects.length,
      note: risk
        ? t("{count} behind plan", { count: risk })
        : t("All projects on track"),
      tone: risk ? "amber" : "green",
      icon: Building2,
      page: "projects",
    },
    {
      title: t("People on site"),
      value: workers.filter((r) => !r.data.check_out).length,
      note: t("{count} check-ins today", { count: workers.length }),
      tone: "neutral",
      icon: Users,
      page: "workforce",
    },
    {
      title: t("Equipment logged today"),
      value: equipment.length,
      note: t("{count} hours of downtime", { count: idle }),
      tone: idle ? "amber" : "neutral",
      icon: Truck,
      page: "equipment",
    },
    {
      title: t("Open requests"),
      value: requests.length,
      note: t("{count} need attention", { count: urgent.length }),
      tone: urgent.length ? "red" : "neutral",
      icon: ClipboardList,
      page: "procurement",
    },
  ];
  return (
    <>
      <div className="overview-metrics">
        {stats.map((s) => (
          <button
            className="metric"
            key={s.title}
            onClick={() => p.navigate(s.page as Page)}
          >
            <span className="metric-title">
              {s.title}
              <s.icon size={18} />
            </span>
            <strong className="metric-value">{s.value}</strong>
            <span className={"metric-note " + s.tone}>
              {s.tone !== "neutral" && <i />}
              {s.note}
            </span>
          </button>
        ))}
      </div>
      <div className="overview-main">
        <section className="panel project-list-panel">
          <SectionHead
            title={t("Active projects")}
            action={t("All projects")}
            onAction={() => p.navigate("projects")}
          />
          <div className="project-list">
            {projects
              .filter((r) => matches(r, p.search))
              .slice(0, 4)
              .map((r) => {
                const count = workers.filter(
                  (a) => a.project_id === r.id && !a.data.check_out,
                ).length;
                return (
                  <button
                    className="project-row"
                    key={r.id}
                    onClick={() => p.open("detail", r)}
                  >
                    <div className="project-row-image">
                      {r.data.image ? (
                        <img src={r.data.image} alt="" />
                      ) : (
                        <Building2 size={30} />
                      )}
                      <span>{r.data.code}</span>
                    </div>
                    <div className="project-row-info">
                      <div className="project-row-title">
                        <h3>{r.data.name}</h3>
                        <ArrowUpRight size={17} />
                      </div>
                      <p>{r.data.location}</p>
                      <div className="project-row-meta">
                        <Badge status={r.status} />
                        <span>
                          <Users size={13} />
                          {t("{count} on site", { count })}
                        </span>
                      </div>
                    </div>
                    <div className="project-row-progress">
                      <div>
                        <strong>
                          {r.data.progress}
                          <small>%</small>
                        </strong>
                        <span>{t("complete")}</span>
                      </div>
                      <div className="progress-track">
                        <i style={{ width: r.data.progress + "%" }} />
                      </div>
                      <span>
                        {t("Due {date}", { date: shortDate(r.data.end_date) })}
                      </span>
                    </div>
                  </button>
                );
              })}
            {!projects.length && (
              <Empty title={t("Your next project starts here")}>
                {t("Create a project, then add your site team and equipment.")}
              </Empty>
            )}
          </div>
          <button
            className="project-list-footer"
            onClick={() => p.navigate("reports")}
          >
            <span className="report-status-icon">
              <FileText size={17} />
            </span>
            <span>
              {t("{submitted} of {total} sites submitted a daily report.", {
                submitted: submittedSites,
                total: projects.length,
              })}
            </span>
            <ArrowRight size={16} />
          </button>
        </section>
        <section className="panel priorities-panel">
          <div className="priority-heading">
            <h2>{t("Needs attention")}</h2>
            <span>{urgent.length}</span>
          </div>
          <p className="priority-intro">
            {t("Requests to move forward today.")}
          </p>
          <div className="priority-list">
            {urgent.slice(0, 3).map((r) => (
              <button
                className="priority-item"
                key={r.id}
                onClick={() => p.open("detail", r)}
              >
                <div>
                  <Badge status={r.data.priority} />
                  <span>
                    {t("Due {date}", { date: shortDate(r.data.deadline) })}
                  </span>
                </div>
                <h3>
                  {r.data.title}
                  <ArrowUpRight size={16} />
                </h3>
                <p>
                  {
                    p.workspace.records.find((a) => a.id === r.project_id)?.data
                      .name
                  }
                </p>
              </button>
            ))}
            {!urgent.length && (
              <Empty title={t("Nothing urgent")}>
                {t("No priority requests in this view.")}
              </Empty>
            )}
          </div>
          <button
            className="panel-footer-link"
            onClick={() => p.navigate("procurement")}
          >
            {t("Review all requests")}
            <ArrowRight size={16} />
          </button>
        </section>
      </div>
      <div className="overview-secondary">
        <section className="panel workforce-panel">
          <SectionHead
            title={t("On-site attendance")}
            sub={t("Worker check-ins over the last 7 days")}
          />
          <div className="attendance-summary">
            <strong>{workers.length}</strong>
            <span>{t("checked in on {date}", { date: shortDate(p.day) })}</span>
          </div>
          <div
            className="attendance-chart"
            aria-label={t("Worker check-ins over seven days")}
          >
            {week.map((d, i) => (
              <div key={d.key} className={i === 6 ? "current" : ""}>
                <div className="attendance-bar">
                  <span>{d.count}</span>
                  <i
                    style={{ height: Math.max(2, (d.count / max) * 100) + "%" }}
                  />
                </div>
                <small>{formatDate(d.date, getLanguage(), "weekday")}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="panel recent-panel">
          <SectionHead
            title={t("Recent activity")}
            action={t("Activity log")}
            onAction={() => p.navigate("activity")}
          />
          <div className="recent-list">
            {activity.map((a) => (
              <div className="recent-item" key={a.id}>
                <span className="recent-icon">
                  {a.action.toLowerCase().includes("report") ? (
                    <FileText size={18} />
                  ) : a.action.toLowerCase().includes("request") ? (
                    <ClipboardList size={18} />
                  ) : (
                    <Truck size={18} />
                  )}
                </span>
                <div>
                  <strong>{label(a.action)}</strong>
                  <p>{JSON.parse(a.details).label || a.user_name}</p>
                  <small>
                    {p.workspace.records.find((r) => r.id === a.project_id)
                      ?.data.name || p.workspace.company.name}
                  </small>
                </div>
                <time>{time(a.created_at)}</time>
              </div>
            ))}
            {!activity.length && (
              <Empty title={t("No activity yet")}>
                {t("Updates from your team will appear here.")}
              </Empty>
            )}
          </div>
          <button
            className="briefing-link"
            onClick={() => p.navigate("assistant")}
          >
            <span className="briefing-link-icon">
              <Lightbulb size={19} />
            </span>
            <span>
              <strong>{t("Read the site briefing")}</strong>
              <small>
                {t("Reports, delays, and priorities in one place.")}
              </small>
            </span>
            <ArrowRight size={18} />
          </button>
        </section>
      </div>
      <div className="dashboard-foot">
        <span>
          <span className="live-dot" />
          {t("Connected to")} {p.workspace.company.name}
        </span>
        <span>{t("Qyzylorda time · UTC+5")}</span>
      </div>
    </>
  );
}
export function Projects(p: PageProps) {
  const [filter, setFilter] = useState("all");
  const projects = byKind(p.records, "project").filter(
    (r) => matches(r, p.search) && (filter === "all" || r.status === filter),
  );
  return (
    <>
      <div className="page-toolbar">
        <div className="segmented">
          {[
            ["all", t("All projects")],
            ["on_track", t("On track")],
            ["at_risk", t("At risk")],
            ["completed", t("Completed")],
          ].map(([id, name]) => (
            <button
              key={id}
              className={filter === id ? "selected" : ""}
              onClick={() => setFilter(id)}
            >
              {name}
            </button>
          ))}
        </div>
        <span className="muted">
          {t("{count} projects", { count: projects.length })}
        </span>
      </div>
      <div className="project-grid full">
        {projects.map((r) => (
          <ProjectCard
            key={r.id}
            project={r}
            workers={
              p.records.filter(
                (a) =>
                  a.kind === "attendance" &&
                  a.project_id === r.id &&
                  !a.data.check_out,
              ).length
            }
            onClick={() => p.open("detail", r)}
          />
        ))}
      </div>
      {!projects.length && <Empty />}
    </>
  );
}
export function RecordList(p: PageProps) {
  const kind = location.hash.includes("procurement") ? "request" : "report";
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState("list");
  const rows = byKind(p.records, kind).filter(
    (r) => matches(r, p.search) && (filter === "all" || r.status === filter),
  );
  const projects = Object.fromEntries(
    byKind(p.workspace.records, "project").map((r) => [r.id, r.data.name]),
  );
  const statuses =
    kind === "report"
      ? ["all", "draft", "submitted", "approved", "rejected"]
      : [
          "all",
          "new",
          "accepted",
          "approved",
          "in_procurement",
          "purchased",
          "in_delivery",
          "delivered",
          "closed",
          "rejected",
        ];
  return (
    <>
      <div className="page-toolbar">
        <div className="toolbar-left">
          <select
            aria-label={t("Filter by status")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? t("All statuses") : label(s)}
              </option>
            ))}
          </select>
          <span className="muted">
            {t(kind === "report" ? "{count} reports" : "{count} requests", {
              count: rows.length,
            })}
          </span>
        </div>
        {kind === "request" && (
          <div className="segmented">
            <button
              className={view === "list" ? "selected" : ""}
              onClick={() => setView("list")}
            >
              {t("List")}
            </button>
            <button
              className={view === "board" ? "selected" : ""}
              onClick={() => setView("board")}
            >
              {t("Board")}
            </button>
          </div>
        )}
      </div>
      {view === "board" && kind === "request" ? (
        <div className="kanban">
          {[
            "new",
            "accepted",
            "approved",
            "in_procurement",
            "purchased",
            "in_delivery",
            "delivered",
            "closed",
            "rejected",
          ].map((s) => (
            <section key={s}>
              <h3>
                {label(s)}{" "}
                <span>{rows.filter((r) => r.status === s).length}</span>
              </h3>
              {rows
                .filter((r) => r.status === s)
                .map((r) => (
                  <button
                    className="kanban-card"
                    key={r.id}
                    onClick={() => p.open("detail", r)}
                  >
                    <Badge status={r.data.priority} />
                    <h4>{r.data.title}</h4>
                    <p>{projects[r.project_id!]}</p>
                    <footer>
                      <span>
                        {r.data.quantity} {t(r.data.unit)}
                      </span>
                      <span>{shortDate(r.data.deadline)}</span>
                    </footer>
                  </button>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  {kind === "report"
                    ? t("Daily report")
                    : t("Purchase request")}
                </th>
                <th>{t("Project")}</th>
                {kind === "request" ? (
                  <>
                    <th>{t("Priority")}</th>
                    <th>{t("Quantity")}</th>
                  </>
                ) : (
                  <th>{t("Workers")}</th>
                )}
                <th>
                  {kind === "report" ? t("Report date") : t("Required by")}
                </th>
                <th>{t("Status")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button
                      className="table-title"
                      onClick={() => p.open("detail", r)}
                    >
                      <span className="table-icon">
                        {kind === "report" ? (
                          <FileText size={18} />
                        ) : (
                          <Package size={18} />
                        )}
                      </span>
                      <span>
                        {r.data.title}
                        <small>
                          {kind === "report"
                            ? r.data.zone
                            : label(r.data.category)}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>{projects[r.project_id!]}</td>
                  {kind === "request" ? (
                    <>
                      <td>
                        <Badge status={r.data.priority} />
                      </td>
                      <td>
                        {r.data.quantity} {t(r.data.unit)}
                      </td>
                    </>
                  ) : (
                    <td>
                      <span className="inline-icon">
                        <Users size={14} />
                        {r.data.workers}
                      </span>
                    </td>
                  )}
                  <td>
                    <span
                      className={
                        kind === "request" &&
                        r.data.deadline < dateToday() &&
                        !["closed", "delivered", "rejected"].includes(r.status)
                          ? "overdue"
                          : ""
                      }
                    >
                      {shortDate(r.data.date || r.data.deadline)}
                    </span>
                  </td>
                  <td>
                    <Badge status={r.status} />
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={t("Open") + " " + r.data.title}
                      onClick={() => p.open("detail", r)}
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty />}
        </div>
      )}
    </>
  );
}
export function Workforce(p: PageProps) {
  const workers = byKind(p.records, "worker").filter((r) =>
    matches(r, p.search),
  );
  const attendance = byKind(p.records, "attendance");
  return (
    <>
      <div className="page-toolbar">
        <span className="muted">
          {t("{count} people in your team", { count: workers.length })}
        </span>
        {can(p.workspace.user.role, "attendance") && (
          <span className="subtle-tag">
            {t("Check-ins use the current server time")}
          </span>
        )}
      </div>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("Team member")}</th>
              <th>{t("Project")}</th>
              <th>{t("Status")}</th>
              <th>{t("Last check-in")}</th>
              <th>{t("Hours today")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {workers.map((w) => {
              const logs = attendance.filter((a) => a.data.worker_id === w.id),
                active = logs.find((a) => !a.data.check_out),
                latest = logs[0];
              const hours = logs
                .filter((a) => dayOf(a.data.check_in) === p.day)
                .reduce(
                  (n, a) =>
                    n +
                    Math.max(
                      0,
                      (new Date(a.data.check_out || Date.now()).getTime() -
                        new Date(a.data.check_in).getTime()) /
                        3600000,
                    ),
                  0,
                );
              return (
                <tr key={w.id}>
                  <td>
                    <div className="person-cell">
                      <Avatar name={w.data.name} />
                      <span>
                        <strong>{w.data.name}</strong>
                        <small>{w.data.trade}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    {
                      p.workspace.records.find((r) => r.id === w.project_id)
                        ?.data.name
                    }
                  </td>
                  <td>
                    <Badge status={active ? "on_site" : "off_site"} />
                  </td>
                  <td>
                    {latest
                      ? `${shortDate(latest.data.check_in)}, ${time(latest.data.check_in)}`
                      : "—"}
                    {latest &&
                      ["check_in_evidence", "check_out_evidence"]
                        .filter((key) => latest.data[key])
                        .map((key) => (
                          <a
                            key={key}
                            href={"/api/evidence/" + latest.id + "/" + key}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {" "}
                            ·{" "}
                            {t(
                              key === "check_in_evidence"
                                ? "Check in"
                                : "Check out",
                            )}{" "}
                            · {t("Photo evidence")}
                          </a>
                        ))}
                  </td>
                  <td>
                    {hours.toFixed(1)} {t("h")}
                  </td>
                  <td>
                    {can(p.workspace.user.role, "attendance") &&
                      (p.workspace.user.role !== "operator" ||
                        w.data.user_id === p.workspace.user.id) && (
                        <button
                          className={
                            "button small " + (active ? "secondary" : "")
                          }
                          onClick={() => p.open("attendance", w)}
                        >
                          {active ? <LogOut size={14} /> : <LogIn size={14} />}{" "}
                          {active ? t("Check out") : t("Check in")}
                        </button>
                      )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!workers.length && <Empty title={t("Build your site team")} />}
      </div>
    </>
  );
}
export function Equipment(p: PageProps) {
  const equipment = byKind(p.records, "equipment").filter((r) =>
    matches(r, p.search),
  );
  return (
    <>
      <div className="page-toolbar">
        <span className="muted">
          {t("{count} equipment assets", { count: equipment.length })}
        </span>
        {can(p.workspace.user.role, "equipmentLog") && (
          <button
            className="button secondary"
            onClick={() => p.open("equipmentLog")}
          >
            <Plus size={16} />
            {t("Log working hours")}
          </button>
        )}
      </div>
      <div className="equipment-grid">
        {equipment.map((e) => {
          const log = p.records.find(
            (r) =>
              r.kind === "equipmentLog" &&
              r.data.equipment_id === e.id &&
              r.data.date === p.day,
          );
          const session = p.records.find(
            (r) =>
              r.kind === "equipmentSession" &&
              r.data.equipment_id === e.id &&
              r.status === "on_site",
          );
          const allowed =
            can(p.workspace.user.role, "equipmentLog") &&
            (p.workspace.user.role !== "operator" ||
              e.data.operator_id === p.workspace.user.id);
          return (
            <section className="panel equipment-card" key={e.id}>
              <div className="equipment-top">
                <span className="equipment-icon">
                  <Truck size={27} />
                </span>
                <Badge status={log?.status || "not_logged"} />
              </div>
              <h3>{e.data.name}</h3>
              {can(p.workspace.user.role, "equipment") && (
                <button
                  className="text-button"
                  onClick={() => p.open("equipment", e)}
                >
                  {t("Edit")}
                </button>
              )}
              <p className="muted">
                {e.data.type} · {e.data.plate}
              </p>
              <p className="location">
                <MapPin size={13} />
                {
                  p.workspace.records.find((r) => r.id === e.project_id)?.data
                    .name
                }
              </p>
              <p className="muted">{t("Manual hours")}</p>
              <div className="equipment-numbers">
                <div>
                  <strong>
                    {log?.data.working_hours ?? "—"}
                    <small> {t("h")}</small>
                  </strong>
                  <span>{t("Working")}</span>
                </div>
                <div>
                  <strong className={log?.data.idle_hours ? "amber" : ""}>
                    {log?.data.idle_hours ?? "—"}
                    <small> {t("h")}</small>
                  </strong>
                  <span>{t("Downtime")}</span>
                </div>
              </div>
              {log?.data.reason && (
                <div className="downtime-reason">
                  <AlertTriangle size={14} />
                  {log.data.reason}
                </div>
              )}
              {session && (
                <p>
                  {label(session.data.state || "arrived")} ·{" "}
                  {time(session.data.state_since || session.data.check_in)}
                </p>
              )}
              <details
                style={{ maxHeight: 340, overflowY: "auto", paddingTop: 12 }}
              >
                <summary style={{ cursor: "pointer", paddingBottom: 10 }}>
                  {t("Equipment timeline")}
                </summary>
                {p.records
                  .filter(
                    (a) =>
                      a.kind === "equipmentSession" &&
                      a.data.equipment_id === e.id,
                  )
                  .map((a) => (
                    <p
                      key={a.id}
                      style={{ paddingBottom: 12, lineHeight: 1.6 }}
                    >
                      {shortDate(a.data.check_in)} · {t("Recorded time")} ·{" "}
                      {t("{worked} h worked · {idle} h idle", sessionHours(a))}
                    </p>
                  ))}
                {p.records
                  .filter(
                    (a) =>
                      a.kind === "equipmentEvent" &&
                      a.data.equipment_id === e.id,
                  )
                  .map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: "12px 0",
                        borderTop: "1px solid #e1e5e1",
                        lineHeight: 1.6,
                      }}
                    >
                      <p>
                        {label(a.data.action)} · {shortDate(a.created_at)}{" "}
                        {time(a.created_at)} · {a.data.reason}
                      </p>
                      <a
                        href={"/api/evidence/" + a.id + "/evidence"}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Photo evidence")}
                      </a>
                    </div>
                  ))}
              </details>
              <footer>
                <span className="manager">
                  <Avatar name={e.data.operator} />
                  {e.data.operator}
                </span>
                {allowed && (
                  <button
                    className="text-button"
                    onClick={() => p.open("equipmentCheck", e)}
                  >
                    {session ? t("Record event") : t("Check in")}
                    <ArrowRight size={14} />
                  </button>
                )}
              </footer>
            </section>
          );
        })}
      </div>
      {!equipment.length && <Empty />}
    </>
  );
}
export function Photos(p: PageProps) {
  const rows = byKind(p.records, "photo").filter((r) => matches(r, p.search));
  return (
    <>
      <div className="page-toolbar">
        <span className="muted">
          {t("{count} photos · A visual record of every milestone", {
            count: rows.length,
          })}
        </span>
        <span className="subtle-tag">
          <ShieldCheck size={14} />
          {t("Originals preserved")}
        </span>
      </div>
      <div className="photo-grid">
        {rows.map((r) => (
          <button
            key={r.id}
            className="photo-card"
            onClick={() => p.open("detail", r)}
          >
            <div
              style={{
                height: 48,
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: 16,
              }}
            >
              <ImagePlus size={20} /> {t("View photo")} · {label(r.data.stage)}
            </div>
            <h3>{r.data.caption}</h3>
            <p>
              {
                p.workspace.records.find((a) => a.id === r.project_id)?.data
                  .name
              }
            </p>
            <footer>
              <span>
                <CalendarDays size={13} />
                {shortDate(r.created_at)}
              </span>
              <ArrowUpRight size={17} />
            </footer>
          </button>
        ))}
      </div>
      {!rows.length && (
        <Empty title={t("Progress worth documenting")}>
          {t("Add your first site photo, and link it to a daily report.")}
        </Empty>
      )}
    </>
  );
}
export function Cameras(p: PageProps) {
  return (
    <>
      <Notice>
        {t(
          "Connect your existing camera system with a secure NVR link. Links open in a new window; live video analytics will come in a later release.",
        )}
      </Notice>
      <div className="equipment-grid">
        {byKind(p.records, "camera")
          .filter((r) => matches(r, p.search))
          .map((r) => (
            <section className="panel camera-card" key={r.id}>
              <div className="camera-preview">
                <Video size={38} />
                <span>
                  {r.data.url
                    ? t("External camera link")
                    : t("Camera not connected")}
                </span>
                <span className="camera-id">{r.data.provider}</span>
              </div>
              <div className="camera-info">
                <h3>{r.data.name}</h3>
                <p>
                  {
                    p.workspace.records.find((a) => a.id === r.project_id)?.data
                      .name
                  }{" "}
                  · {r.data.zone}
                </p>
                <footer>
                  <Badge status={r.data.url ? "configured" : "not_connected"} />
                  {r.data.url ? (
                    <a
                      className="text-button"
                      href={r.data.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("Open camera")}
                      <ExternalLink size={14} />
                    </a>
                  ) : (
                    can(p.workspace.user.role, "camera") && (
                      <button
                        className="text-button"
                        onClick={() => p.open("camera", r)}
                      >
                        {t("Connect")}
                        <ArrowRight size={14} />
                      </button>
                    )
                  )}
                </footer>
              </div>
            </section>
          ))}
      </div>
      {!byKind(p.records, "camera").length && (
        <Empty title={t("Eyes on every site")}>
          {t("Add a camera link to access your existing NVR system.")}
        </Empty>
      )}
    </>
  );
}
export function ActivityPage(p: PageProps) {
  const [entries, setEntries] = useState(p.workspace.activity);
  const [offset, setOffset] = useState<number | null>(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const data = await api("/audit?offset=" + offset);
      setEntries((old) => (offset === 0 ? data.rows : [...old, ...data.rows]));
      setOffset(data.next_offset);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <section className="panel activity-panel">
      <SectionHead
        title={t("Workspace activity")}
        sub={t("An audit trail of changes across your sites.")}
      />
      {entries
        .filter((a) => !p.project || a.project_id === p.project)
        .map((a) => (
          <div className="activity-row" key={a.id}>
            <span className="activity-icon">
              <ActivityIcon size={18} />
            </span>
            <div>
              <strong>{label(a.action)}</strong>
              <p>{JSON.parse(a.details).label || a.user_name}</p>
              <small>
                {p.workspace.records.find((r) => r.id === a.project_id)?.data
                  .name || p.workspace.company.name}
              </small>
            </div>
            <time>
              {shortDate(a.created_at)} · {time(a.created_at)}
            </time>
          </div>
        ))}
      {["director", "admin", "it"].includes(p.workspace.user.role) &&
        offset !== null && (
          <button
            className="button secondary"
            onClick={load}
            disabled={loading}
          >
            {t("Load more")}
          </button>
        )}
      {error && <p role="alert">{error}</p>}
      {!entries.length && (
        <Empty title={t("A fresh start")}>
          {t("Your team's activity will appear here.")}
        </Empty>
      )}
    </section>
  );
}
export function Assistant(p: PageProps) {
  const [question, setQuestion] = useState("What needs my attention today?");
  const requests = byKind(p.records, "request").filter(
    (r) => !["closed", "rejected"].includes(r.status),
  );
  const reports = byKind(p.records, "report").filter(
    (r) => r.data.date === p.day,
  );
  const logs = byKind(p.records, "equipmentLog").filter(
    (r) => r.data.date === p.day && r.data.idle_hours > 0,
  );
  const risk = byKind(p.records, "project").filter(
    (r) => r.status === "at_risk" || r.data.progress < r.data.planned,
  );
  return (
    <div className="assistant-layout">
      <section className="assistant-intro">
        <span className="assistant-orb">
          <Sparkles size={35} />
        </span>
        <span className="eyebrow">{t("YOUR SITE BRIEFING")}</span>
        <h2>{t("What’s happening on site?")}</h2>
        <p>
          {t(
            "Choose a question to review the records from your selected projects.",
          )}
        </p>
        <div className="assistant-questions">
          {[
            "What needs my attention today?",
            "Which projects are behind plan?",
            "Why is equipment idle?",
            "What did the team report today?",
          ].map((q) => (
            <button
              key={q}
              className={question === q ? "active" : ""}
              onClick={() => setQuestion(q)}
            >
              {t(q)}
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
        <div className="assistant-disclosure">
          <ShieldCheck size={17} />
          <span>
            {t(
              "Live, rules-based insights. Decisions and approvals stay with your team.",
            )}
          </span>
        </div>
      </section>
      <section className="panel assistant-answer">
        <div className="answer-head">
          <Sparkles size={20} />
          <strong>{t("Siteflow briefing")}</strong>
          <span>{shortDate(p.day)}</span>
        </div>
        <h2>{t(question)}</h2>
        {question.includes("attention") ? (
          <>
            <p>
              {t(
                "Open purchase requests: {count}. Urgent or critical: {urgent}.",
                {
                  count: requests.length,
                  urgent: requests.filter((r) => r.data.priority !== "normal")
                    .length,
                },
              )}
            </p>
            {requests
              .filter((r) => r.data.priority !== "normal")
              .map((r) => (
                <button
                  className="insight-item"
                  key={r.id}
                  onClick={() => p.open("detail", r)}
                >
                  <AlertTriangle size={19} />
                  <span>
                    <strong>{r.data.title}</strong>
                    <small>
                      {
                        p.workspace.records.find((a) => a.id === r.project_id)
                          ?.data.name
                      }{" "}
                      · {t("Due {date}", { date: shortDate(r.data.deadline) })}
                    </small>
                  </span>
                  <Badge status={r.data.priority} />
                </button>
              ))}
            <div className="recommendation">
              <Lightbulb size={20} />
              <div>
                <strong>{t("Suggested next step")}</strong>
                <p>
                  {t(
                    "Review critical requests with procurement and confirm delivery dates before assigning tomorrow's work.",
                  )}
                </p>
              </div>
            </div>
          </>
        ) : question.includes("behind") ? (
          <>
            {risk.length ? (
              <p>
                {t("{count} projects need a schedule review.", {
                  count: risk.length,
                })}
              </p>
            ) : (
              <p>
                {t("No projects are currently behind their recorded plan.")}
              </p>
            )}
            {risk.map((r) => (
              <button
                className="insight-item"
                key={r.id}
                onClick={() => p.open("detail", r)}
              >
                <Building2 size={20} />
                <span>
                  <strong>{r.data.name}</strong>
                  <small>
                    {t("Actual {actual}% · Planned {planned}%", {
                      actual: r.data.progress,
                      planned: r.data.planned,
                    })}
                  </small>
                </span>
                <ArrowUpRight size={18} />
              </button>
            ))}
            <Notice>
              {t(
                "Progress percentages are entered by project managers. Detailed quantity-based planning is part of Version 2.",
              )}
            </Notice>
          </>
        ) : question.includes("idle") ? (
          <>
            {logs.length ? (
              <p>
                {t("{hours} idle hours were recorded on {date}.", {
                  hours: logs.reduce((n, r) => n + r.data.idle_hours, 0),
                  date: shortDate(p.day),
                })}
              </p>
            ) : (
              <p>{t("No downtime has been recorded for this date.")}</p>
            )}
            {logs.map((r) => (
              <div className="insight-item" key={r.id}>
                <Truck size={20} />
                <span>
                  <strong>
                    {
                      p.workspace.records.find(
                        (a) => a.id === r.data.equipment_id,
                      )?.data.name
                    }
                  </strong>
                  <small>{r.data.reason || t("Reason not specified")}</small>
                </span>
                <strong>
                  {r.data.idle_hours} {t("h")}
                </strong>
              </div>
            ))}
          </>
        ) : (
          <>
            {reports.map((r) => (
              <button
                className="insight-item report-insight"
                key={r.id}
                onClick={() => p.open("detail", r)}
              >
                <FileText size={20} />
                <span>
                  <strong>{r.data.title}</strong>
                  <small>{r.data.completed}</small>
                </span>
                <Badge status={r.status} />
              </button>
            ))}
            {!reports.length && <Empty title={t("No reports for this date")} />}
          </>
        )}
        <div className="source-note">
          <CheckCircle2 size={14} />
          {t(
            "Source: records visible to your role in the selected project scope.",
          )}
        </div>
      </section>
    </div>
  );
}

export function RecordForm({
  type,
  record,
  workspace,
  project,
  onSaved,
}: {
  type: string;
  record?: SiteRecord;
  workspace: Workspace;
  project: string;
  onSaved: () => void;
}) {
  const projects = byKind(workspace.records, "project");
  const [team, setTeam] = useState<any[]>([]);
  useEffect(() => {
    if ([...managers, "it"].includes(workspace.user.role))
      api("/users")
        .then(setTeam)
        .catch(() => {});
  }, [workspace.user.role]);
  const key = `siteflow-draft:${workspace.user.id}:${project || "all"}`;
  const [values, setValues] = useState<Record<string, any>>(() => {
    let draft = {};
    if (type === "report" && !record)
      try {
        draft = JSON.parse(localStorage.getItem(key) || "{}");
      } catch {}
    return {
      project_id: record?.project_id || project || projects[0]?.id || "",
      name: "",
      title: "",
      start_date: dateToday(),
      milestone: false,
      location: "",
      code: "",
      manager: workspace.user.name,
      end_date: dateToday(),
      date: dateToday(),
      zone: "",
      raw_text: "",
      completed: "",
      workers: "",
      journal: {
        description: "",
        unit: "",
        quantity: null,
        crew: "",
        materials: "",
        supervisor: "",
        inspection_notes: "",
      },
      equipment: "",
      materials: "",
      problems: "",
      weather: "",
      signature: workspace.user.name,
      category: "material",
      priority: "normal",
      quantity: 1,
      unit: "pcs",
      deadline: dateToday(),
      description: "",
      responsible: "",
      trade: "",
      email: "",
      phone: "",
      type: "",
      plate: "",
      operator: workspace.user.name,
      operator_id:
        workspace.user.role === "operator" ? workspace.user.id : null,
      action: "",
      equipment_id: record?.kind === "equipment" ? record.id : "",
      working_hours: 0,
      idle_hours: 0,
      reason: "",
      caption: "",
      stage: "during",
      report_id: "",
      url: "",
      provider: "NVR",
      progress: 0,
      planned: 0,
      budget: 0,
      ...draft,
      ...record?.data,
    };
  });
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [aiBusy, setAiBusy] = useState(false),
    [draft, setDraft] = useState<any>(null),
    [credentials, setCredentials] = useState<{email:string;temporary_password:string}|null>(null),
    [fileName, setFileName] = useState("");
  const set = (k: string, v: any) => setValues((x) => ({ ...x, [k]: v }));
  const [customOptions, setCustomOptions] = useState<Record<string, boolean>>(
    {},
  );
  const selector = (k: string, caption: string, options: string[]) => {
    const custom =
      customOptions[k] ||
      (!!values[k] && !options.some((v) => t(v) === values[k]));
    return (
      <Field
        label={caption}
        required={custom || isRequiredField(type, k, values)}
      >
        <select
          required={isRequiredField(type, k, values)}
          value={custom ? "__other" : values[k] || ""}
          onChange={(e) => {
            setCustomOptions((prev) => ({
              ...prev,
              [k]: e.target.value === "__other",
            }));
            set(k, e.target.value === "__other" ? "" : e.target.value);
          }}
        >
          <option value="">—</option>
          {options.map((v) => (
            <option key={v} value={t(v)}>
              {t(v)}
            </option>
          ))}
          <option value="__other">{t("Other")}</option>
        </select>
        {custom && (
          <input
            aria-label={t("Specify other")}
            required
            value={values[k] || ""}
            maxLength={fieldLimit(k)}
            onChange={(e) => set(k, e.target.value)}
          />
        )}
      </Field>
    );
  };
  useEffect(() => {
    if (type === "report" && !record) {
      try {
        localStorage.setItem(key, JSON.stringify(values));
      } catch {
        setError(
          t(
            "Your browser could not save a local draft. Keep this window open until you submit.",
          ),
        );
      }
    }
  }, [values, type, record, key]);
  const input = (
    k: string,
    caption: string,
    options: {
      type?: string;
      required?: boolean;
      wide?: boolean;
      placeholder?: string;
      min?: number;
      max?: number;
    } = {},
  ) => (
    <Field
      label={caption}
      wide={options.wide}
      required={options.required ?? isRequiredField(type, k, values)}
    >
      {options.type === "textarea" ? (
        <textarea
          maxLength={fieldLimit(k)}
          value={values[k] ?? ""}
          required={options.required ?? isRequiredField(type, k, values)}
          placeholder={options.placeholder}
          onChange={(e) => set(k, e.target.value)}
          rows={k === "raw_text" || k === "completed" ? 4 : 3}
        />
      ) : (
        <input
          maxLength={fieldLimit(k)}
          type={options.type || "text"}
          value={values[k] ?? ""}
          required={options.required ?? isRequiredField(type, k, values)}
          min={options.min ?? numericRules[k]?.min}
          max={options.max ?? numericRules[k]?.max}
          step={options.type === "number" ? "any" : undefined}
          onFocus={(event) => { if (options.type === "number") event.currentTarget.select(); }}
          placeholder={options.placeholder}
          onChange={(e) => set(k, e.target.value)}
        />
      )}
    </Field>
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (customOptions.weather && !values.weather.trim())
        throw new Error(t("Specify other"));
      const prepared = prepareForm(type, values);
      if (type === "equipmentLog")
        await api("/equipment-log", "POST", prepared);
      else if (type === "attendance")
        await api("/attendance", "POST", {
          worker_id: record!.id,
          action: workspace.records.some(
            (r) =>
              r.kind === "attendance" &&
              r.data.worker_id === record!.id &&
              r.status === "on_site",
          )
            ? "check_out"
            : "check_in",
          data_url: values.data_url,
        });
      else if (type === "equipmentCheck")
        await api("/equipment/" + record!.id + "/check", "POST", {
          action:
            values.action ||
            (workspace.records.some(
              (r) =>
                r.kind === "equipmentSession" &&
                r.data.equipment_id === record!.id &&
                r.status === "on_site",
            )
              ? "check_out"
              : "check_in"),
          data_url: values.data_url,
          reason: values.reason,
          signature: values.signature,
        });
      else {
        if (type === "report" && !String(prepared.completed || "").trim())
          prepared.completed = prepared.raw_text;
        const result = await api(
          "/records/" + (record?.id || type),
          record ? "PATCH" : "POST",
          {
            project_id: values.project_id,
            version: record?.version,
            data: { ...prepared, report_id: values.report_id || null },
          },
        );
        if (result.account) {
          setCredentials(result.account);
          return;
        }
      }
      if (type === "report") localStorage.removeItem(key);
      onSaved();
    } catch (e) {
      const problem = e as Error & { field?: string };
      setError(
        (problem.field
          ? t(
              problem.field
                .replaceAll("_", " ")
                .replace(/^./, (c) => c.toUpperCase()),
            ) + ": "
          : "") + t(problem.message),
      );
    } finally {
      setBusy(false);
    }
  }
  async function improve() {
    setError("");
    setAiBusy(true);
    try {
      setDraft(
        await api("/ai/improve", "POST", {
          project_id: values.project_id,
          raw_text: values.raw_text,
          context: {
            workers: Number(values.workers),
            equipment: values.equipment,
            weather: values.weather,
          },
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }
  async function fileChanged(file?: File) {
    set("data_url", "");
    setFileName("");
    setError("");
    if (!file) return;
    setBusy(true);
    try {
      set("data_url", await compressPhoto(file));
      setFileName(file.name);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const journalInput = (key: string, title: string, type = "text") => (
    <Field label={title} wide>
      <input
        type={type}
        value={values.journal?.[key] ?? ""}
        onChange={(e) => set("journal", { ...values.journal, [key]: e.target.value })}
        maxLength={key === "quantity" ? 20 : 1000}
      />
    </Field>
  );
  if (credentials) return (
    <div className="panel" style={{ padding: 24 }}>
      <h3>{t("Worker account created")}</h3>
      <p>{t("Give these credentials to the worker securely. The password is shown only once.")}</p>
      <p><strong>{t("Email")}</strong><br/><code>{credentials.email}</code></p>
      <p><strong>{t("Temporary password")}</strong><br/><code>{credentials.temporary_password}</code></p>
      <button className="button" onClick={onSaved}>{t("Done")}</button>
    </div>
  );
  return (
    <form onSubmit={submit}>
      <p className="draft-hint">
        {t(
          "Required fields must be completed. Optional fields can be skipped.",
        )}
      </p>
      <div className="form-grid">
        {!["project", "equipmentCheck", "attendance"].includes(type) && (
          <Field label={t("Project / construction site")} wide>
            <select
              required
              value={values.project_id}
              onChange={(e) => set("project_id", e.target.value)}
            >
              <option value="" disabled>
                {t("Select a project")}
              </option>
              {projects.map((r) => (
                <option value={r.id} key={r.id}>
                  {r.data.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {type === "project" && (
          <>
            {input("name", t("Project name"), {
              required: true,
              wide: true,
              placeholder: t("e.g. Riverside Residence"),
            })}
            {input("location", t("Location"), { required: true })}
            {record && (
              <Field label={t("Short code")}>
                <input value={record.data.code} readOnly />
              </Field>
            )}
            {input("manager", t("Project manager"), { required: true })}
            {input("end_date", t("Target completion"), {
              type: "date",
              required: true,
            })}
            {input("progress", t("Actual progress (%)"), {
              type: "number",
              min: 0,
              max: 100,
            })}
            {input("planned", t("Planned progress (%)"), {
              type: "number",
              min: 0,
              max: 100,
            })}
            {input("description", t("About this project"), {
              type: "textarea",
              wide: true,
            })}
          </>
        )}
        {type === "task" && (
          <>
            {input("title", t("Task title"), { required: true, wide: true })}
            {input("start_date", t("Start date"), { type: "date", required: true })}
            {input("end_date", t("End date"), { type: "date", required: true })}
            {input("progress", t("Progress %"), { type: "number", min: 0, max: 100 })}
            <Field label={t("Milestone")}>
              <input type="checkbox" checked={!!values.milestone} onChange={(e) => set("milestone", e.target.checked)} />
            </Field>
            {input("description", t("Description"), { type: "textarea", wide: true })}
          </>
        )}
        {type === "report" && (
          <>
            {!record && (
              <div className="field-wide draft-hint">
                <span className="live-dot" />
                {t("Draft saved on this device as you type")}
              </div>
            )}
            {!record ? (
              input("raw_text", t("Notes for AI analysis"), {
                type: "textarea",
                required: true,
                wide: true,
                placeholder: t(
                  "Completed works, quantities, crew, equipment, and any problems…",
                ),
              })
            ) : (
              <div className="field-wide">
                <Notice>
                  {t(
                    "Original site notes are preserved. You can edit the final report below.",
                  )}
                </Notice>
              </div>
            )}
            {!record && (
              <div className="field-wide ai-form-row">
                <button
                  className="button ai-button"
                  type="button"
                  onClick={improve}
                  disabled={
                    aiBusy || values.raw_text.trim().length < 5 || !values.project_id
                  }
                >
                  {aiBusy ? <Spinner /> : <Sparkles size={16} />}
                  {t("Structure my report")}
                </button>
                <span>
                  {workspace.ai === "local_rules"
                    ? t("Local formatting · AI key not configured")
                    : workspace.ai === "deepseek"
                      ? `DeepSeek · ${t("AI draft · You review every detail")}`
                      : t("AI draft · You review every detail")}
                </span>
              </div>
            )}
            {draft && (
              <div className="field-wide ai-draft">
                <div className="ai-draft-heading">
                  <Sparkles size={17} />
                  <strong>
                    {draft.provider === "local_rules"
                      ? t("Rules-based draft")
                      : draft.provider === "deepseek"
                        ? `DeepSeek · ${t("AI-generated draft")}`
                        : t("AI-generated draft")}
                  </strong>
                  <Badge status="pending_review" />
                </div>
                <h4>{t("Summary")}</h4>
                <p>{draft.result.summary}</p>
                <h4>{t("Completed works")}</h4>
                <p>{draft.result.completed}</p>
                <p>{t("Workers present")}: {draft.result.workers ?? "—"}</p>
                <h4>{t("Risks to review")}</h4>
                <p>
                  {draft.result.risks.join(" ") ||
                    t("No risk keywords detected. Please review.")}
                </p>
                {draft.result.missing_fields.length > 0 && (
                  <p className="amber">
                    {t("Missing:")} {draft.result.missing_fields.join(", ")}
                  </p>
                )}
                {draft.result.suggested_request && (
                  <p>
                    <strong>{t("Suggested request:")}</strong>{" "}
                    {draft.result.suggested_request}
                  </p>
                )}
                <button
                  type="button"
                  className="button small"
                  onClick={() => {
                    setValues((v) => ({
                      ...v,
                      completed: draft.result.completed,
                      problems: draft.result.problems,
                      workers: draft.result.workers ?? v.workers,
                      zone: draft.result.work_zone || v.zone,
                      weather: draft.result.weather || v.weather,
                      equipment: draft.result.equipment_used || v.equipment,
                      materials: draft.result.materials || v.materials,
                      journal: draft.result.journal || v.journal,
                      analysis_id: draft.id,
                    }));
                    setDraft(null);
                  }}
                >
                  <Check size={14} />
                  {t("Use this draft for review")}
                </button>
              </div>
            )}
            {input("title", t("Report title"), {
              required: true,
              wide: true,
              placeholder: t("e.g. Electrical installation · Level 4"),
            })}
            {input("date", t("Report date"), { type: "date", required: true })}
            {input("zone", t("Work zone"), {
              required: true,
              placeholder: t("Tower A · Level 4"),
            })}
            {input("completed", t("Completed works — final report"), {
              type: "textarea",
              wide: true,
            })}
            {input("workers", t("Workers present"), {
              type: "number",
              min: 0,
            })}
            {selector("weather", t("Weather"), weatherStates)}
            {input("equipment", t("Equipment used"), {
              placeholder: t("Crane TC-01, 3 working hours"),
            })}
            {input("materials", t("Materials used"), {
              placeholder: t("Cable trays: 100 m"),
            })}
            {input("problems", t("Problems, delays, safety & quality issues"), {
              type: "textarea",
              wide: true,
            })}
            <div className="field-wide"><h3>{t("Production journal")}</h3><p className="muted">{t("Check the AI suggestions against the site notes before saving.")}</p></div>
            {journalInput("description", t("Work description and conditions"))}
            {journalInput("unit", t("Unit of measure"))}
            {journalInput("quantity", t("Completed quantity"), "number")}
            {journalInput("crew", t("Crew and foreman"))}
            {journalInput("materials", t("Materials and quality"))}
            {journalInput("supervisor", t("Supervising technical staff"))}
            {journalInput("inspection_notes", t("Inspection remarks"))}
            {input("signature", t("Signed by"), { required: true, wide: true })}
          </>
        )}
        {type === "request" && (
          <>
            {input("title", t("Item / service"), {
              required: true,
              wide: true,
              placeholder: t("e.g. Cable trays, 200 × 100 mm"),
            })}
            <Field label={t("Category")} required>
              <select
                value={values.category}
                onChange={(e) => set("category", e.target.value)}
              >
                {[
                  "material",
                  "tool",
                  "equipment",
                  "fuel",
                  "service",
                  "other",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label={t("Priority")} required>
              <select
                value={values.priority}
                onChange={(e) => set("priority", e.target.value)}
              >
                {["normal", "urgent", "critical"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            {input("quantity", t("Quantity"), {
              type: "number",
              required: true,
              min: 0.01,
            })}
            {input("unit", t("Unit"), {
              required: true,
              placeholder: "m, pcs, m³, t",
            })}
            {input("deadline", t("Required by"), {
              type: "date",
              required: true,
            })}
            {input("responsible", t("Responsible procurement manager"), {
              required: true,
            })}
            {input("description", t("Reason & specifications"), {
              type: "textarea",
              wide: true,
            })}
          </>
        )}
        {type === "worker" && (
          <>
            {input("name", t("Full name"), { required: true, wide: true })}
            {selector("trade", t("Trade / specialization"), occupations)}
            {(workspace.user.role === "director" || !!record?.data.email) && input("email", t("Worker email for sign-in"), {
              type: "email",
              required: workspace.user.role === "director" && !record,
              wide: true,
            })}
            {input("phone", t("Phone number"), { type: "tel" })}
            {team.length > 0 && (workspace.user.role !== "director" || !!record) && (
              <Field label={t("Link to user account (optional)")} wide>
                <select
                  value={values.user_id || ""}
                  onChange={(e) => set("user_id", e.target.value || null)}
                >
                  <option value="">{t("No account linked")}</option>
                  {team
                    .filter(
                      (u) =>
                        ["director", "admin"].includes(u.role) ||
                        u.project_ids.includes(values.project_id),
                    )
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
          </>
        )}
        {type === "equipment" && (
          <>
            {input("name", t("Equipment name"), { required: true, wide: true })}
            {input("type", t("Equipment type"), { required: true })}
            {input("plate", t("Registration / asset number"), {
              required: true,
            })}
            {input("operator", t("Operator name"), {
              required: true,
              wide: true,
            })}
            {team.length > 0 && (
              <Field label={t("Assigned operator account (optional)")} wide>
                <select
                  value={values.operator_id || ""}
                  onChange={(e) => set("operator_id", e.target.value || null)}
                >
                  <option value="">{t("No account linked")}</option>
                  {team
                    .filter(
                      (u) =>
                        ["director", "admin"].includes(u.role) ||
                        u.project_ids.includes(values.project_id),
                    )
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
          </>
        )}
        {type === "equipmentLog" && (
          <>
            <Field label={t("Equipment")} wide>
              <select
                value={values.equipment_id}
                required
                onChange={(e) => set("equipment_id", e.target.value)}
              >
                <option value="">{t("Select equipment")}</option>
                {byKind(workspace.records, "equipment")
                  .filter(
                    (r) =>
                      r.project_id === values.project_id &&
                      (workspace.user.role !== "operator" ||
                        r.data.operator_id === workspace.user.id),
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.data.name}
                    </option>
                  ))}
              </select>
            </Field>
            {input("date", t("Date"), {
              type: "date",
              required: true,
              wide: true,
            })}
            {input("working_hours", t("Working hours"), {
              type: "number",
              min: 0,
              max: 24,
              required: true,
            })}
            {input("idle_hours", t("Idle hours"), {
              type: "number",
              min: 0,
              max: 24,
              required: true,
            })}
            <Field label={t("Downtime reason")} wide>
              <select
                required={values.idle_hours > 0}
                value={values.reason}
                onChange={(e) => set("reason", e.target.value)}
              >
                <option value="">{t("No downtime")}</option>
                {[
                  "No material",
                  "No prepared work front",
                  "Equipment failure",
                  "Weather delay",
                  "No operator",
                  "Management delay",
                ].map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </Field>
            {input("signature", t("Operator signature (full name)"), {
              required: true,
              wide: true,
            })}
          </>
        )}
        {["equipmentCheck", "attendance"].includes(type) && (
          <>
            <Field label={t("Photo evidence")} wide>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                required
                onChange={(e) => void fileChanged(e.target.files?.[0])}
              />
              {values.data_url && (
                <details>
                  <summary>{t("View photo")}</summary>
                  <img
                    src={values.data_url}
                    alt={t("Photo evidence")}
                    style={{ maxWidth: "100%", maxHeight: 220 }}
                  />
                </details>
              )}
            </Field>
            {type === "equipmentCheck" && (
              <Field label={t("Action")} wide>
                <select
                  aria-label={t("Action")}
                  value={values.action}
                  onChange={(e) => set("action", e.target.value)}
                  required
                >
                  <option value="">{t("Choose action")}</option>
                  {(workspace.records.find(
                    (r) =>
                      r.kind === "equipmentSession" &&
                      r.data.equipment_id === record!.id &&
                      r.status === "on_site",
                  )
                    ? equipmentActions(
                        workspace.records.find(
                          (r) =>
                            r.kind === "equipmentSession" &&
                            r.data.equipment_id === record!.id &&
                            r.status === "on_site",
                        )?.data.state,
                      )
                    : ["check_in"]
                  ).map((action) => (
                    <option key={action} value={action}>
                      {label(action)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {values.action === "pause" &&
              input("reason", t("Downtime reason"), {
                required: true,
                wide: true,
              })}
          </>
        )}
        {type === "equipmentCheck" && (
          <>
            <Notice>
              {t("{action}: {name}. The current time will be recorded.", {
                action:
                  values.action ||
                  (workspace.records.some(
                    (r) =>
                      r.kind === "equipmentSession" &&
                      r.data.equipment_id === record!.id &&
                      r.status === "on_site",
                  )
                    ? t("Check out")
                    : t("Check in")),
                name: record?.data.name || "",
              })}
            </Notice>
            {input("signature", t("Operator signature (full name)"), {
              required: true,
              wide: true,
            })}
          </>
        )}
        {type === "camera" && (
          <>
            {input("name", t("Camera name"), { required: true })}
            {input("zone", t("Work zone"), { required: true })}
            {input("url", t("Secure camera / NVR URL"), {
              type: "url",
              required: true,
              wide: true,
              placeholder: "https://your-nvr.example.com",
            })}
            {input("provider", t("Camera system"), {
              placeholder: t("Hikvision, Dahua, NVR"),
            })}
            {input("description", t("Notes"), { type: "textarea", wide: true })}
            <div className="field-wide">
              <Notice>
                {t(
                  "Use a camera login page or secure share link. Do not include passwords in the URL.",
                )}
              </Notice>
            </div>
          </>
        )}
        {type === "photo" && (
          <>
            <label className="upload-field field-wide">
              <ImagePlus size={32} />
              <strong>
                {fileName || t("Choose a site photo")} · {t("Required")}
              </strong>
              <span>{t("JPEG, PNG or WebP · Stored photo up to 1.5 MB")}</span>
              <input
                aria-label={t("Choose a site photo")}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                onChange={(e) => fileChanged(e.target.files?.[0])}
              />
            </label>
            {values.data_url && (
              <details className="field-wide">
                <summary>{t("View photo")}</summary>
                <img
                  className="upload-preview field-wide"
                  src={values.data_url}
                  alt={t("Photo preview")}
                />
              </details>
            )}
            {input("caption", t("Caption / work type"), {
              required: true,
              wide: true,
            })}
            <Field label={t("Work stage")} required>
              <select
                value={values.stage}
                onChange={(e) => set("stage", e.target.value)}
              >
                {["before", "during", "after"].map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Link to daily report")}>
              <select
                value={values.report_id}
                onChange={(e) => set("report_id", e.target.value)}
              >
                <option value="">{t("No report linked")}</option>
                {byKind(workspace.records, "report")
                  .filter((r) => r.project_id === values.project_id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.data.title}
                    </option>
                  ))}
              </select>
            </Field>
          </>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <footer className="form-footer">
        <span>
          {type === "report"
            ? t("Saved as a draft. Submit it when ready.")
            : t("Changes are saved to your workspace.")}
        </span>
        <button
          type="submit"
          className="button"
          disabled={
            busy ||
            aiBusy ||
            (["photo", "equipmentCheck", "attendance"].includes(type) &&
              !values.data_url)
          }
        >
          {busy ? <Spinner /> : <Check size={16} />}{" "}
          {type === "report"
            ? t("Save report draft")
            : type === "photo"
              ? t("Upload photo")
              : record
                ? t("Save changes")
                : t(
                    "Create " +
                      (type === "equipmentLog" ? "equipment log" : type),
                  )}
        </button>
      </footer>
    </form>
  );
}

function ProjectGanttWeb({ records, projectId, canManage, open }: {
  records: SiteRecord[];
  projectId: string;
  canManage: boolean;
  open: (type: string, record?: SiteRecord, projectId?: string) => void;
}) {
  const tasks = records.filter((r) => r.kind === "task" && r.project_id === projectId)
    .sort((a, b) => a.data.start_date.localeCompare(b.data.start_date));
  const start = tasks.length ? Math.min(...tasks.map((r) => Date.parse(r.data.start_date + "T00:00:00Z"))) : 0;
  const end = tasks.length ? Math.max(...tasks.map((r) => Date.parse(r.data.end_date + "T00:00:00Z"))) + 86400000 : 0;
  const span = Math.max(1, end - start);
  return <section className="project-gantt">
    <div className="project-gantt-head"><h3>{t("Project Gantt chart")}</h3>{canManage && <button className="button small" onClick={() => open("task", undefined, projectId)}>{t("Add schedule task")}</button>}</div>
    <p className="muted">{t("Tasks, dates, milestones and actual progress")}</p>
    {!tasks.length ? <p className="muted">{t("Add tasks to build the timeline.")}</p> : <div className="gantt-scroll"><div className="gantt-canvas">
      <div className="gantt-range"><span>{shortDate(new Date(start).toISOString())}</span><span>{shortDate(new Date(end - 86400000).toISOString())}</span></div>
      {tasks.map((task) => {
        const left = ((Date.parse(task.data.start_date + "T00:00:00Z") - start) / span) * 100;
        const right = ((Date.parse(task.data.end_date + "T00:00:00Z") + 86400000 - start) / span) * 100;
        return <button key={task.id} className="gantt-row" onClick={() => open("task", task)} disabled={!canManage}>
          <span className="gantt-label">{task.data.milestone ? "◆ " : ""}{task.data.title}<small>{shortDate(task.data.start_date)} — {shortDate(task.data.end_date)} · {task.data.progress}%</small></span>
          <span className="gantt-track"><span className="gantt-bar" style={{ left: `${left}%`, width: `${Math.max(1, right - left)}%` }}><i style={{ width: `${task.data.progress}%` }} /></span></span>
        </button>;
      })}
    </div></div>}
  </section>;
}

function ProjectJournalWeb({ records, projectId }: { records: SiteRecord[]; projectId: string }) {
  const reports = records.filter((r) => r.kind === "report" && r.project_id === projectId && r.status === "approved")
    .sort((a, b) => a.data.date.localeCompare(b.data.date));
  return <section className="project-journal">
    <div className="project-gantt-head"><h3>{t("Production journal")}</h3><div className="detail-actions">
      <a className="button small secondary" href={`/api/export/pdf?kind=journal&project_id=${encodeURIComponent(projectId)}&lang=${getLanguage()}`}>{t("Download PDF")}</a>
      <a className="button small secondary" href={`/api/export/xlsx?kind=journal&project_id=${encodeURIComponent(projectId)}&lang=${getLanguage()}`}>{t("Download Excel")}</a>
    </div></div>
    <p className="muted">{t("Approved daily reports form the journal for this project.")}</p>
    {!reports.length ? <p className="muted">{t("No approved journal entries yet.")}</p> : <div className="journal-scroll"><table><thead><tr>
      {["Date", "No.", "Work description and conditions", "Unit of measure", "Completed quantity", "Crew and foreman", "Materials and quality", "Supervising technical staff", "Inspection remarks"].map((heading) => <th key={heading}>{t(heading)}</th>)}
    </tr></thead><tbody>{reports.map((report, index) => { const j = report.data.journal || {}; return <tr key={report.id}>
      <td>{shortDate(report.data.date)}</td><td>{index + 1}</td><td>{j.description || report.data.completed}</td><td>{j.unit || "—"}</td><td>{j.quantity ?? "—"}</td><td>{j.crew || "—"}</td><td>{j.materials || "—"}</td><td>{j.supervisor || "—"}</td><td>{j.inspection_notes || "—"}</td>
    </tr>; })}</tbody></table></div>}
  </section>;
}

export function RecordDetail({
  record: r,
  workspace,
  act,
  open,
}: {
  record: SiteRecord;
  workspace: Workspace;
  act: PageProps["act"];
  open: PageProps["open"];
}) {
  const [comment, setComment] = useState(""),
    [reason, setReason] = useState("");
  const role = workspace.user.role;
  const project = workspace.records.find((a) => a.id === r.project_id);
  const exportUrl = (format: string) =>
    `/api/export/${format}?kind=${r.kind}&id=${r.id}&lang=${getLanguage()}`;
  async function status(s: string) {
    await act(
      () =>
        api("/records/" + r.id + "/status", "POST", {
          status: s,
          version: r.version,
          reason,
        }),
      t("Status updated: {status}", { status: label(s) }),
    );
  }
  if (r.kind === "photo")
    return (
      <>
        <img className="detail-photo" src={r.data.url} alt={r.data.caption} />
        <div className="detail-meta">
          <Badge status={r.data.stage} />
          <span>{project?.data.name}</span>
          <span>{shortDate(r.created_at)}</span>
        </div>
        {r.data.sample ? (
          <Notice>
            {t(
              "Demonstration image. Upload site photos to preserve original evidence.",
            )}
          </Notice>
        ) : (
          <p className="muted">
            {t("Original preserved · SHA-256:")}
            {r.data.sha256.slice(0, 20)}…
          </p>
        )}
      </>
    );
  if (r.kind === "project")
    return (
      <>
        {r.data.image && (
          <img className="detail-project-cover" src={r.data.image} alt="" />
        )}
        <div className="detail-meta">
          <Badge status={r.status} />
          <span>
            <MapPin size={14} />
            {r.data.location}
          </span>
        </div>
        <p>{r.data.description}</p>
        <div className="detail-stats">
          <div>
            <span>{t("Actual progress")}</span>
            <strong>{r.data.progress}%</strong>
          </div>
          <div>
            <span>{t("Planned progress")}</span>
            <strong>{r.data.planned}%</strong>
          </div>
          <div>
            <span>{t("Target completion")}</span>
            <strong>{shortDate(r.data.end_date)}</strong>
          </div>
        </div>
        <div className="progress-track">
          <i style={{ width: r.data.progress + "%" }} />
        </div>
        <ProjectGanttWeb
          records={workspace.records}
          projectId={r.id}
          canManage={can(role, "task")}
          open={open}
        />
        <ProjectJournalWeb records={workspace.records} projectId={r.id} />
        <SectionHead title={t("On this project")} />
        {[
          ["report", t("Daily reports")],
          ["request", t("Purchase requests")],
          ["worker", t("Team members")],
          ["equipment", t("Equipment assets")],
        ].map(([kind, title]) => (
          <div className="detail-line" key={kind}>
            <span>{title}</span>
            <strong>
              {
                workspace.records.filter(
                  (a) => a.project_id === r.id && a.kind === kind,
                ).length
              }
            </strong>
          </div>
        ))}
        {can(role, "project") && (
          <div className="detail-actions">
            <button className="button" onClick={() => open("project", r)}>
              {t("Edit project")}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </>
    );
  const actions =
    r.kind === "request"
      ? (flow[r.status] || []).filter((s) =>
          s === "approved"
            ? managers.includes(role)
            : s === "closed"
              ? [...managers, "foreman", "procurement"].includes(role)
              : [...managers, "procurement"].includes(role),
        )
      : r.kind === "report"
        ? r.status === "submitted" && role === "director"
          ? ["approved", "rejected"]
          : ["draft", "rejected"].includes(r.status) &&
              role === "foreman" &&
              r.created_by === workspace.user.id
            ? ["submitted"]
            : []
        : [];
  return (
    <>
      <div className="detail-meta">
        <Badge status={r.status} />
        {r.kind === "request" && <Badge status={r.data.priority} />}
        <span>{project?.data.name}</span>
      </div>
      {r.kind === "request" ? (
        <>
          <div className="detail-stats">
            <div>
              <span>{t("Quantity")}</span>
              <strong>
                {r.data.quantity} {t(r.data.unit)}
              </strong>
            </div>
            <div>
              <span>{t("Required by")}</span>
              <strong>{shortDate(r.data.deadline)}</strong>
            </div>
            <div>
              <span>{t("Assigned to")}</span>
              <strong className="small-text">{r.data.responsible}</strong>
            </div>
          </div>
          <h3>{t("Request details")}</h3>
          <p className="preserve-lines">
            {r.data.description || t("No additional specifications.")}
          </p>
          <div className="workflow">
            {[
              "new",
              "accepted",
              "approved",
              "in_procurement",
              "purchased",
              "in_delivery",
              "delivered",
              "closed",
            ].map((s, i) => {
              const idx = [
                "new",
                "accepted",
                "approved",
                "in_procurement",
                "purchased",
                "in_delivery",
                "delivered",
                "closed",
              ].indexOf(r.status);
              return (
                <div key={s} className={i <= idx ? "done" : ""}>
                  {i < idx ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                  <span>{label(s)}</span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="detail-stats">
            <div>
              <span>{t("Report date")}</span>
              <strong>{shortDate(r.data.date)}</strong>
            </div>
            <div>
              <span>{t("Workers")}</span>
              <strong>{r.data.workers}</strong>
            </div>
            <div>
              <span>{t("Weather")}</span>
              <strong className="small-text">
                {r.data.weather || t("Not recorded")}
              </strong>
            </div>
          </div>
          {[
            ["zone", t("Work zone")],
            ["completed", t("Completed works")],
            ["equipment", t("Equipment")],
            ["materials", t("Materials used")],
            ["problems", t("Problems, delays & observations")],
          ].map(([key, title]) => (
            <section className="report-section" key={key}>
              <h3>{title}</h3>
              <p className="preserve-lines">
                {r.data[key] || t("Not recorded")}
              </p>
            </section>
          ))}
          <details className="original-notes">
            <summary>{t("Original site notes")}</summary>
            <p className="preserve-lines">{r.data.raw_text}</p>
          </details>
          {r.data.ai_result && (
            <details className="original-notes">
              <summary>{t("Draft and recommendations")}</summary>
              <p>{r.data.ai_result.summary}</p>
              {r.data.ai_result.risks.map((s: string) => (
                <p key={s}>{s}</p>
              ))}
            </details>
          )}
          <div className="signature">
            <ShieldCheck size={18} />
            <span>
              {t("Signed by")} <strong>{r.data.signature}</strong>
              {r.data.approved_at && (
                <small>
                  {t("Approved {date}, {time}", {
                    date: shortDate(r.data.approved_at),
                    time: time(r.data.approved_at),
                  })}{" "}
                  · {r.data.approved_by}
                </small>
              )}
            </span>
          </div>
          <div className="linked-photos">
            {workspace.records
              .filter((a) => a.kind === "photo" && a.data.report_id === r.id)
              .map((a) => (
                <button
                  className="button secondary"
                  key={a.id}
                  onClick={() => open("detail", a)}
                >
                  {t("View photo")} · {a.data.caption}
                </button>
              ))}
          </div>
        </>
      )}
      {r.data.rejection_reason && (
        <p className="form-error">
          {t("Returned for correction:")}
          {r.data.rejection_reason}
        </p>
      )}
      <div className="detail-actions">
        <a className="button secondary" href={exportUrl("pdf")}>
          <Download size={15} />
          PDF
        </a>
        <a className="button secondary" href={exportUrl("xlsx")}>
          <Download size={15} />
          Excel
        </a>
        {r.kind === "report" &&
          ["draft", "rejected"].includes(r.status) &&
          can(role, "report") &&
          r.created_by === workspace.user.id && (
            <button
              className="button secondary"
              onClick={() => open("report", r)}
            >
              {t("Edit report")}
            </button>
          )}
        {actions
          .filter((s) => s !== "rejected")
          .map((s) => (
            <button key={s} className="button" onClick={() => status(s)}>
              {s === "submitted" ? <Send size={15} /> : <Check size={15} />}{" "}
              {(
                {
                  approved: t("Approve"),
                  submitted: t("Submit for approval"),
                  accepted: t("Accept request"),
                  in_procurement: t("Start procurement"),
                  purchased: t("Mark purchased"),
                  in_delivery: t("Dispatch delivery"),
                  delivered: t("Confirm delivery"),
                  closed: t("Close request"),
                } as Record<string, string>
              )[s] || label(s)}
            </button>
          ))}
      </div>
      {actions.includes("rejected") && (
        <div className="reject-row">
          <input
            aria-label={t("Reason for rejection")}
            placeholder={t("Reason for rejection / correction")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            className="button danger"
            disabled={!reason.trim()}
            onClick={() => status("rejected")}
          >
            {t("Reject")}
          </button>
        </div>
      )}
      {r.kind === "report" &&
        r.data.ai_result?.suggested_request &&
        can(role, "request") && (
          <div className="recommendation">
            <Lightbulb size={20} />
            <div>
              <strong>{t("Suggested purchase request")}</strong>
              <p>{r.data.ai_result.suggested_request}</p>
              <button className="text-button" onClick={() => open("request")}>
                {t("Review a new request")}
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      {r.kind === "request" && (
        <section className="comments">
          <h3>{t("Team discussion")}</h3>
          {workspace.records
            .filter((a) => a.kind === "comment" && a.data.request_id === r.id)
            .map((a) => (
              <div className="comment" key={a.id}>
                <Avatar
                  name={
                    a.created_by === workspace.user.id
                      ? workspace.user.name
                      : t("Team member")
                  }
                />
                <div>
                  <p>{a.data.body}</p>
                  <small>
                    {shortDate(a.created_at)} · {time(a.created_at)}
                  </small>
                </div>
              </div>
            ))}
          {[...managers, "foreman", "procurement"].includes(role) && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await act(
                  () =>
                    api("/records/comment", "POST", {
                      project_id: r.project_id,
                      data: { request_id: r.id, body: comment },
                    }),
                  t("Comment added"),
                );
                setComment("");
              }}
            >
              <input
                aria-label={t("Add a comment")}
                placeholder={t("Add an update for your team…")}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
              />
              <button
                className="button"
                type="submit"
                disabled={!comment.trim()}
              >
                <Send size={16} />
                <span>{t("Send")}</span>
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}

export function Settings({
  workspace,
  onSaved,
}: {
  workspace: Workspace;
  onSaved: () => void;
}) {
  const language = useLanguage();
  const [company, setCompany] = useState(workspace.company.name),
    [color, setColor] = useState(workspace.company.color),
    [users, setUsers] = useState<any[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [currentPassword, setCurrentPassword] = useState(""),
    [newPassword, setNewPassword] = useState("");
  const allowed = ["admin", "director", "it"].includes(workspace.user.role);
  useEffect(() => {
    if ([...managers, "it"].includes(workspace.user.role))
      api("/users")
        .then(setUsers)
        .catch((e) => setError(e.message));
  }, [workspace.user.role]);
  return (
    <div className="settings-grid">
      <section className="panel settings-panel">
        <SectionHead
          title={t(workspace.user.must_change_password ? "Change your temporary password" : "Change password")}
          sub={workspace.user.must_change_password ? t("Change your temporary password to use the app.") : undefined}
        />
        <form onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api("/auth/change-password", "POST", {
              current_password: currentPassword,
              new_password: newPassword,
            });
            setCurrentPassword("");
            setNewPassword("");
            setNotice(t("Password changed."));
            onSaved();
          } catch (cause) {
            setError((cause as Error).message);
          } finally {
            setBusy(false);
          }
        }}>
          <Field label={t("Current password")} required>
            <input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </Field>
          <Field label={t("New password · at least 12 characters")} required>
            <input type="password" autoComplete="new-password" required minLength={12} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          </Field>
          <button className="button" disabled={busy || newPassword.length < 12}>{t("Save password")}</button>
        </form>
        {notice && <p className="success-text">{notice}</p>}
        {error && <p className="form-error">{error}</p>}
      </section>
      {!workspace.user.must_change_password && <>
      {workspace.user.role === "admin" && (
        <section className="panel settings-panel">
          <SectionHead title={t("Company modules")} />
          {(["cameras", "assistant"] as const).map((key) => (
            <label key={key} className="checkbox-row">
              <input
                type="checkbox"
                checked={workspace.features?.[key] !== false}
                onChange={async (e) => {
                  try {
                    await api("/features", "PATCH", {
                      cameras: workspace.features?.cameras !== false,
                      assistant: workspace.features?.assistant !== false,
                      [key]: e.target.checked,
                    });
                    onSaved();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              />
              {t(key === "cameras" ? "Site cameras" : "Report assistant")}
            </label>
          ))}
        </section>
      )}
      <section className="panel settings-panel">
        <SectionHead
          title={t("App language")}
          sub={t("Language saved on this device.")}
        />
        <Field label={t("Language")}>
          <select
            aria-label={t("Language")}
            value={language}
            onChange={(e) => {
              try {
                setLanguage(e.target.value as "ru" | "kk");
              } catch {
                setError(t("Could not save language. Please try again."));
              }
            }}
          >
            {languages.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <p>{t("KZT · Kazakhstan time (UTC+5)")}</p>
      </section>
      <section className="panel settings-panel">
        <SectionHead
          title={t("Company identity")}
          sub={t("Make your workspace feel like home.")}
        />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api("/company", "PATCH", { name: company, color });
              setNotice(t("Company settings saved."));
              onSaved();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label={t("Company name")} required>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              required
              disabled={!allowed}
            />
          </Field>
          <Field label={t("Brand color")}>
            <div className="color-input">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                disabled={!allowed}
              />
              <span>{color}</span>
            </div>
          </Field>
          {allowed && (
            <button className="button" disabled={busy}>
              {busy ? <Spinner /> : <Check size={16} />}
              {t("Save settings")}
            </button>
          )}
        </form>
        {notice && <p className="success-text">{notice}</p>}
        {error && <p className="form-error">{error}</p>}
        <div className="settings-note">
          <ShieldCheck size={20} />
          <p>
            {t(
              "Company data is isolated in the API. Project access is checked for every read and change.",
            )}
          </p>
        </div>
      </section>
      <section className="panel settings-panel">
        <SectionHead
          title={t("Your team")}
          sub={t("People and permissions in this company.")}
        />
        {users.map((u) => (
          <div className="team-row" key={u.id}>
            <Avatar name={u.name} />
            <div>
              <strong>{u.name}</strong>
              <small>{u.email}</small>
            </div>
            <Badge status={u.role} />
            {allowed &&
              u.id !== workspace.user.id &&
              u.role !== "director" &&
              (workspace.user.role === "director" || u.role !== "admin") && (
                <details>
                  <summary>
                    {t("Edit employee")}
                    {u.disabled ? " · " + t("Disabled") : ""}
                  </summary>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      setBusy(true);
                      setError("");
                      try {
                        await api("/users/" + u.id, "PATCH", {
                          name: data.get("name"),
                          role: data.get("role"),
                          project_ids: data.getAll("projects"),
                          disabled: data.get("disabled") === "on",
                        });
                        setUsers(await api("/users"));
                        onSaved();
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Field label={t("Full name")} required>
                      <input name="name" defaultValue={u.name} required />
                    </Field>
                    <Field label={t("Role")} required>
                      <select name="role" defaultValue={u.role}>
                        {[
                          "foreman",
                          "project_manager",
                          "procurement",
                          "operator",
                          "it",
                          ...(workspace.user.role === "director"
                            ? ["admin", "director"]
                            : []),
                        ].map((role) => (
                          <option key={role} value={role}>
                            {label(role)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <fieldset>
                      <legend>{t("Assigned projects")}</legend>
                      {byKind(workspace.records, "project").map((r) => (
                        <label key={r.id} className="checkbox-row">
                          <input
                            type="checkbox"
                            name="projects"
                            value={r.id}
                            defaultChecked={u.project_ids.includes(r.id)}
                          />
                          {r.data.name}
                        </label>
                      ))}
                    </fieldset>
                    <label>
                      <input
                        name="disabled"
                        type="checkbox"
                        defaultChecked={!!u.disabled}
                      />
                      {t("Disable account")}
                    </label>
                    <button className="button" disabled={busy}>
                      {t("Save changes")}
                    </button>
                  </form>
                </details>
              )}
          </div>
        ))}
        {allowed && (
          <details className="invite-form">
            <summary>
              <Plus size={16} />
              {t("Add team member")}
            </summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                setError("");
                setBusy(true);
                try {
                  await api("/users", "POST", {
                    name: data.get("name"),
                    email: data.get("email"),
                    password: data.get("password"),
                    role: data.get("role"),
                    project_ids: data.getAll("projects"),
                  });
                  setUsers(await api("/users"));
                  form.reset();
                  setNotice(
                    t("Team member created. Share credentials securely."),
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Field label={t("Full name")} required>
                <input name="name" required />
              </Field>
              <Field label={t("Email")} required>
                <input name="email" type="email" required />
              </Field>
              <Field label={t("Temporary password (12+ characters)")} required>
                <input
                  name="password"
                  type="password"
                  minLength={12}
                  required
                  autoComplete="new-password"
                />
              </Field>
              <Field label={t("Role")} required>
                <select name="role">
                  {[
                    "foreman",
                    "project_manager",
                    "procurement",
                    "operator",
                    "director",
                    "admin",
                    "it",
                  ]
                    .filter(
                      (r) =>
                        workspace.user.role === "director" ||
                        !["director", "admin"].includes(r),
                    )
                    .map((r) => (
                      <option value={r} key={r}>
                        {label(r)}
                      </option>
                    ))}
                </select>
              </Field>
              <fieldset>
                <legend>{t("Assigned projects")}</legend>
                {byKind(workspace.records, "project").map((r) => (
                  <label className="checkbox-row" key={r.id}>
                    <input name="projects" type="checkbox" value={r.id} />
                    {r.data.name}
                  </label>
                ))}
              </fieldset>
              <button className="button" disabled={busy}>
                {t("Create account")}
              </button>
            </form>
          </details>
        )}
      </section>
      </>}
    </div>
  );
}
import {
  occupations,
  weatherStates,
  numericRules,
  fieldLimit,
  prepareForm,
  isRequiredField,
} from "../shared/form-rules";
import { compressPhoto } from "./photo-upload";
