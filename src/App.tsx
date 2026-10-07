import { formatDate } from "../shared/messages";
import { t, getLanguage, getLocale, useLanguage } from "./i18n";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  LayoutDashboard,
  Building2,
  FileText,
  ClipboardList,
  Users,
  Truck,
  Images,
  Video,
  Sparkles,
  Settings as SettingsIcon,
  HelpCircle,
  ChevronsUpDown,
  Search,
  Bell,
  ChevronRight,
  Plus,
  Download,
  CalendarDays,
  Menu,
  X,
  LogOut,
  CheckCircle2,
  CircleAlert,
  ArrowRight,
  WifiOff,
  Activity,
  PanelLeftClose,
} from "lucide-react";
import {
  api,
  can,
  pageAllowed,
  dateToday,
  label,
  shortDate,
  type Page,
  type SiteRecord,
  type Workspace,
} from "./types";
import { Avatar, Modal, Spinner } from "./components";
import {
  Overview,
  Projects,
  RecordList,
  Workforce,
  Equipment,
  Photos,
  Cameras,
  Assistant,
  ActivityPage,
  Settings,
  RecordForm,
  RecordDetail,
  type PageProps,
} from "./pages";

const allowDemo =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";
const getNavigation = () => [
  { id: "overview", label: t("Overview"), icon: LayoutDashboard },
  { id: "projects", label: t("Projects"), icon: Building2 },
  { id: "reports", label: t("Daily reports"), icon: FileText },
  { id: "procurement", label: t("Procurement"), icon: ClipboardList },
  { id: "workforce", label: t("Workforce"), icon: Users },
  { id: "equipment", label: t("Equipment"), icon: Truck },
  { id: "photos", label: t("Photo journal"), icon: Images },
  { id: "cameras", label: t("Site cameras"), icon: Video },
];
const getHeadings = (): Record<
  Page,
  { title: string; sub: string; action?: string; kind?: string }
> => ({
  overview: {
    title: t("Site overview"),
    sub: t("Keep track of today’s work across your sites."),
    action: t("Create report"),
    kind: "report",
  },
  projects: {
    title: t("Projects"),
    sub: t("Schedules, progress, and the people responsible."),
    action: t("New project"),
    kind: "project",
  },
  reports: {
    title: t("Daily reports"),
    sub: t("Review site updates and approve completed work."),
    action: t("Create report"),
    kind: "report",
  },
  procurement: {
    title: t("Procurement"),
    sub: t("Track requests, approvals, and deliveries."),
    action: t("New request"),
    kind: "request",
  },
  workforce: {
    title: t("Workforce"),
    sub: t("Attendance and working hours across your sites."),
    action: t("Add worker"),
    kind: "worker",
  },
  equipment: {
    title: t("Equipment"),
    sub: t("Working hours, downtime, and operator logs."),
    action: t("Add equipment"),
    kind: "equipment",
  },
  photos: {
    title: t("Photo journal"),
    sub: t("Site photos, organized by project and work stage."),
    action: t("Upload photo"),
    kind: "photo",
  },
  cameras: {
    title: t("Site cameras"),
    sub: t("Open the camera systems connected to your projects."),
    action: t("Add camera"),
    kind: "camera",
  },
  assistant: {
    title: t("Site briefing"),
    sub: t("A summary of your project records and outstanding issues."),
  },
  activity: {
    title: t("Activity log"),
    sub: t("Recent changes, submissions, and approvals."),
  },
  settings: {
    title: t("Settings"),
    sub: t("Company details, team members, and project access."),
  },
});
const readPage = (): Page => {
  const id = location.hash.replace("#/", "").split("?")[0] as Page;
  return Object.hasOwn(getHeadings(), id) ? id : "overview";
};
export default function App() {
  useLanguage();
  const nav = getNavigation(),
    headings = getHeadings();
  const [workspace, setWorkspace] = useState<Workspace | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [page, setPage] = useState<Page>(readPage),
    [project, setProject] = useState(""),
    [day, setDay] = useState(dateToday()),
    [search, setSearch] = useState(""),
    [mobile, setMobile] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    [toast, setToast] = useState<{ text: string; error?: boolean } | null>(
      null,
    ),
    [modal, setModal] = useState<{ type: string; id?: string; projectId?: string } | null>(null),
    [notifications, setNotifications] = useState(false),
    [profile, setProfile] = useState(false),
    [exportMenu, setExportMenu] = useState(false),
    [demo, setDemo] = useState(false);
  const reload = useCallback(async () => {
    const data = await api("/bootstrap");
    setWorkspace(data);
    setError("");
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const config = await api("/config");
        if (!alive) return;
        setDemo(allowDemo && config.demo);
        try {
          await reload();
        } catch {
          if (
            allowDemo &&
            config.demo &&
            !sessionStorage.getItem("siteflow-logged-out")
          ) {
            await api("/auth/demo", "POST", { role: "director" });
            await reload();
          }
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [reload]);
  useEffect(() => {
    const change = () => {
      setPage(readPage());
      setSearch("");
      setMobile(false);
    };
    const status = () => setOnline(navigator.onLine);
    addEventListener("hashchange", change);
    addEventListener("online", status);
    addEventListener("offline", status);
    return () => {
      removeEventListener("hashchange", change);
      removeEventListener("online", status);
      removeEventListener("offline", status);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!workspace) return;
    const timer = setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible")
        reload().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [workspace?.user.id, reload]);
  useEffect(() => {
    if (workspace?.user.must_change_password && page !== "settings") {
      setPage("settings");
      location.hash = "/settings";
      return;
    }
    if (workspace && !pageAllowed(workspace.user.role, page)) {
      const target =
        workspace.user.role === "procurement"
          ? "procurement"
          : workspace.user.role === "operator"
            ? "equipment"
            : workspace.user.role === "worker"
              ? "workforce"
            : "activity";
      setPage(target);
      location.hash = "/" + target;
    }
  }, [workspace?.user.role, workspace?.user.must_change_password, page]);
  const navigate = (p: Page) => {
    location.hash = "/" + p;
    setPage(p);
    setSearch("");
    setMobile(false);
    setNotifications(false);
    setProfile(false);
  };
  const open = (type: string, r?: SiteRecord, projectId?: string) => {
    setModal({ type, id: r?.id, projectId });
  };
  const close = useCallback(() => setModal(null), []);
  const act = async (work: () => Promise<unknown>, message: string) => {
    try {
      await work();
      await reload();
      setToast({ text: message });
    } catch (e) {
      setToast({ text: (e as Error).message, error: true });
    }
  };
  if (loading)
    return (
      <div className="loading-screen">
        <img src="/icon.svg" alt="Siteflow" />
        <Spinner />
        <p>{t("Bringing your sites together…")}</p>
      </div>
    );
  if (!workspace)
    return (
      <Auth
        demo={demo}
        error={error}
        onSignedIn={async () => {
          sessionStorage.removeItem("siteflow-logged-out");
          await reload();
          navigate("overview");
        }}
      />
    );
  const current = headings[page];
  const projects = workspace.records.filter((r) => r.kind === "project");
  const records = workspace.records.filter(
    (r) => !project || r.project_id === project || r.id === project,
  );
  const props: PageProps = {
    workspace,
    records,
    project,
    day,
    search,
    navigate,
    open,
    act,
  };
  const modalRecord = workspace.records.find((r) => r.id === modal?.id);
  const requests = records.filter(
    (r) =>
      r.kind === "request" &&
      !["closed", "rejected", "delivered"].includes(r.status) &&
      r.data.priority !== "normal",
  );
  const alerts = [
    ...requests.map((r) => ({
      record: r,
      title: r.data.title,
      detail: t("{priority} purchase request · due {date}", {
        priority: label(r.data.priority),
        date: shortDate(r.data.deadline),
      }),
    })),
    ...records
      .filter((r) => r.kind === "report" && r.status === "submitted")
      .map((r) => ({
        record: r,
        title: r.data.title,
        detail: t("Daily report awaiting review"),
      })),
  ];
  const exportKind = (
    {
      overview: "report",
      projects: "project",
      reports: "report",
      procurement: "request",
      workforce: "attendance",
      equipment: "equipmentSession",
    } as Record<string, string>
  )[page];
  async function logout() {
    await api("/auth/logout", "POST");
    sessionStorage.setItem("siteflow-logged-out", "1");
    setWorkspace(null);
    setProfile(false);
    setProject("");
  }
  return (
    <div
      className="app"
      style={
        {
          "--brand":
            workspace.company.color === "#1b3933"
              ? "#c64f2e"
              : workspace.company.color,
        } as React.CSSProperties
      }
    >
      {mobile && (
        <div className="sidebar-overlay" onClick={() => setMobile(false)} />
      )}
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <a className="brand" href="#/overview">
          <img src="/icon.svg" alt="" />
          <span>
            siteflow<span className="brand-period">.</span>
          </span>
        </a>
        <button className="company-switch" onClick={() => navigate("settings")}>
          <span className="company-avatar">
            <Building2 size={19} />
          </span>
          <span>
            <strong>{workspace.company.name}</strong>
            <small>
              {workspace.demo && workspace.user.company_id === "company-atlas"
                ? t("Demo workspace")
                : t("Company workspace")}
            </small>
          </span>
          <ChevronsUpDown size={14} />
        </button>
        <div className="nav-group-label">{t("WORKSPACE")}</div>
        <nav>
          {nav
            .filter(
              (item) =>
                pageAllowed(workspace.user.role, item.id) &&
                !(
                  item.id === "cameras" && workspace.features?.cameras === false
                ) &&
                !(
                  item.id === "assistant" &&
                  workspace.features?.assistant === false
                ),
            )
            .map((item) => (
              <button
                key={item.id}
                className={"nav-link " + (page === item.id ? "active" : "")}
                onClick={() => navigate(item.id as Page)}
              >
                <item.icon size={19} />
                <span>{item.label}</span>
                {item.id === "procurement" && requests.length > 0 && (
                  <span className="nav-count">{requests.length}</span>
                )}
              </button>
            ))}
        </nav>
        <div className="nav-group-label intelligence-label">{t("TOOLS")}</div>
        {pageAllowed(workspace.user.role, "assistant") &&
          workspace.features?.assistant !== false && (
            <button
              className={
                "nav-link assistant-nav " +
                (page === "assistant" ? "active" : "")
              }
              onClick={() => navigate("assistant")}
            >
              <Sparkles size={19} />
              <span>{t("Site assistant")}</span>
            </button>
          )}
        {pageAllowed(workspace.user.role, "activity") && (
          <button
            className={"nav-link " + (page === "activity" ? "active" : "")}
            onClick={() => navigate("activity")}
          >
            <Activity size={19} />
            <span>{t("Activity log")}</span>
          </button>
        )}
        <div className="sidebar-bottom">
          <button
            className={"nav-link " + (page === "settings" ? "active" : "")}
            onClick={() => navigate("settings")}
          >
            <SettingsIcon size={18} />
            <span>{t("Settings")}</span>
          </button>
          <button className="nav-link" onClick={() => open("help")}>
            <HelpCircle size={18} />
            <span>{t("Help & support")}</span>
            <ArrowRight size={14} />
          </button>
          <div className="sidebar-user">
            <Avatar name={workspace.user.name} />
            <div>
              <strong>{workspace.user.name}</strong>
              <small>{label(workspace.user.role)}</small>
            </div>
            <button
              aria-label={t("Sign out")}
              className="icon-button"
              onClick={logout}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              aria-label={t("Open navigation")}
              className="icon-button mobile-menu"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span>{t("Workspace")}</span>
            <ChevronRight size={14} />
            <strong>
              {nav.find((n) => n.id === page)?.label ||
                (
                  {
                    assistant: t("Site assistant"),
                    activity: t("Activity log"),
                    settings: t("Settings"),
                  } as any
                )[page]}
            </strong>
          </div>
          <div className="topbar-right">
            <label className="search-box">
              <Search size={17} />
              <input
                aria-label={t("Search this view")}
                placeholder={t("Search this view…")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span>⌕</span>
            </label>
            <div className="notification-wrapper">
              <button
                className="icon-button notification-button"
                aria-label={t("Notifications")}
                onClick={() => {
                  setNotifications(!notifications);
                  setProfile(false);
                }}
              >
                <Bell size={20} />
                {alerts.length > 0 && <i />}
              </button>
              {notifications && (
                <div className="popover notifications">
                  <h3>
                    {t("Needs your attention")}
                    <span>{alerts.length}</span>
                  </h3>
                  {alerts.length ? (
                    alerts.map((a) => (
                      <button
                        key={a.record.id}
                        onClick={() => {
                          open("detail", a.record);
                          setNotifications(false);
                        }}
                      >
                        <span className="notification-dot" />
                        <span>
                          <strong>{a.title}</strong>
                          <small>{a.detail}</small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))
                  ) : (
                    <p className="muted">{t("You're all caught up.")}</p>
                  )}
                </div>
              )}
            </div>
            <div className="topbar-divider" />
            <div className="profile-wrapper">
              <button
                className="profile-button"
                aria-label={t("Account menu")}
                onClick={() => {
                  setProfile(!profile);
                  setNotifications(false);
                }}
              >
                <Avatar name={workspace.user.name} />
                <span>{workspace.user.name.split(" ")[0]}</span>
                <ChevronsUpDown size={13} />
              </button>
              {profile && (
                <div className="popover profile-popover">
                  <strong>{workspace.user.name}</strong>
                  <small>{workspace.user.email}</small>
                  {allowDemo && workspace.demo && (
                    <>
                      <label>
                        {t("Explore a demo role")}
                        <select
                          value={
                            workspace.user.company_id === "company-atlas"
                              ? workspace.user.role
                              : ""
                          }
                          onChange={async (e) => {
                            await act(
                              () =>
                                api("/auth/demo", "POST", {
                                  role: e.target.value,
                                }),
                              t("Demo role changed"),
                            );
                            setProject("");
                            setProfile(false);
                          }}
                        >
                          <option value="" disabled>
                            {t("Select demo role")}
                          </option>
                          {[
                            "director",
                            "project_manager",
                            "foreman",
                            "procurement",
                            "operator",
                            "admin",
                            "it",
                          ].map((r) => (
                            <option key={r} value={r}>
                              {label(r)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  <button onClick={logout}>
                    <LogOut size={16} />
                    {t("Sign out / create a company")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        {!online && (
          <div className="offline-banner">
            <WifiOff size={15} />
            {t(
              "You're offline. Report drafts are saved on this device. Reconnect to submit changes.",
            )}
          </div>
        )}
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {formatDate(day, getLanguage(), "full")}
              </div>
              <h1>{current.title}</h1>
              <p>{current.sub}</p>
            </div>
            <div className="heading-actions">
              {exportKind && (
                <div className="export-wrapper">
                  <button
                    className="button secondary"
                    onClick={() => setExportMenu(!exportMenu)}
                  >
                    <Download size={15} />
                    <span>{t("Export")}</span>
                  </button>
                  {exportMenu && (
                    <div className="popover export-popover">
                      {["xlsx", "pdf"].map((f) => (
                        <a
                          key={f}
                          onClick={() => setExportMenu(false)}
                          href={`/api/export/${f}?kind=${exportKind}&lang=${getLanguage()}${project ? "&project_id=" + project : ""}`}
                        >
                          {f === "xlsx"
                            ? t("Excel workbook (.xlsx)")
                            : "PDF (.pdf)"}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {current.kind &&
                can(workspace.user.role, current.kind) &&
                !(
                  current.kind === "project" &&
                  workspace.user.role === "project_manager"
                ) && (
                  <button
                    className="button"
                    onClick={() => open(current.kind!)}
                  >
                    <Plus size={17} />
                    {current.action}
                  </button>
                )}
            </div>
          </div>
          {page !== "settings" && (
            <div className="scope-bar">
              <div className="scope-tabs">
                <span className="scope-label">
                  {page === "overview"
                    ? t("Summary")
                    : nav.find((n) => n.id === page)?.label ||
                      t("Workspace insights")}
                  <span>
                    {page === "overview"
                      ? projects.filter((r) => r.status !== "completed").length
                      : ""}
                  </span>
                </span>
                {page === "overview" && (
                  <button onClick={() => navigate("activity")}>
                    {t("Site activity")}
                  </button>
                )}
              </div>
              <div className="scope-controls">
                <label className="scope-select">
                  <Building2 size={15} />
                  <select
                    aria-label={t("Project filter")}
                    value={project}
                    onChange={(e) => setProject(e.target.value)}
                  >
                    <option value="">{t("All projects")}</option>
                    {projects.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.data.name}
                      </option>
                    ))}
                  </select>
                </label>
                {["overview", "workforce", "equipment", "assistant"].includes(
                  page,
                ) && (
                  <label className="date-filter">
                    <CalendarDays size={15} />
                    <input
                      aria-label={t("Dashboard date")}
                      type="date"
                      value={day}
                      onChange={(e) => {
                        if (e.target.value) setDay(e.target.value);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
          <div className="page-content" key={page}>
            {page === "overview" ? (
              <Overview {...props} />
            ) : page === "projects" ? (
              <Projects {...props} />
            ) : ["reports", "procurement"].includes(page) ? (
              <RecordList {...props} />
            ) : page === "workforce" ? (
              <Workforce {...props} />
            ) : page === "equipment" ? (
              <Equipment {...props} />
            ) : page === "photos" ? (
              <Photos {...props} />
            ) : page === "cameras" ? (
              <Cameras {...props} />
            ) : page === "assistant" ? (
              <Assistant {...props} />
            ) : page === "activity" ? (
              <ActivityPage {...props} />
            ) : (
              <Settings workspace={workspace} onSaved={reload} />
            )}
          </div>
        </main>
      </div>
      {modal && (
        <Modal
          title={
            modal.type === "help"
              ? t("Welcome to Siteflow")
              : modal.type === "detail"
                ? modalRecord?.data.title ||
                  modalRecord?.data.name ||
                  modalRecord?.data.caption ||
                  t("Record details")
                : modalRecord
                  ? t("Edit record")
                  : (
                      {
                        report: t("Create a daily report"),
                        request: t("New purchase request"),
                        project: t("Start a new project"),
                        worker: t("Add a team member"),
                        equipment: t("Add equipment"),
                        camera: t("Connect a camera"),
                        photo: t("Add to the photo journal"),
                        equipmentLog: t("Log equipment working hours"),
                      } as Record<string, string>
                    )[modal.type] || label(modal.type)
          }
          subtitle={
            modal.type === "detail"
              ? undefined
              : modal.type === "help"
                ? t("From the first check-in to the final report.")
                : workspace.company.name
          }
          onClose={close}
          wide={["report", "detail"].includes(modal.type)}
        >
          {modal.type === "help" ? (
            <div className="help-content">
              <p>
                {t(
                  "Siteflow brings your construction sites into one shared workspace.",
                )}
              </p>
              {[
                [
                  "1",
                  t("Set up your projects"),
                  t(
                    "Create a project, then add workers, equipment, and camera links.",
                  ),
                ],
                [
                  "2",
                  t("Capture the day"),
                  t(
                    "Check your crew in, record equipment hours, upload photos, and prepare a daily report.",
                  ),
                ],
                [
                  "3",
                  t("Turn observations into action"),
                  t(
                    "Submit purchase requests, track deliveries, and approve reports.",
                  ),
                ],
                [
                  "4",
                  t("Keep the big picture in view"),
                  t(
                    "Use the overview and site briefing to review priority requests and downtime.",
                  ),
                ],
              ].map(([n, title, desc]) => (
                <div key={n}>
                  <span>{n}</span>
                  <section>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                  </section>
                </div>
              ))}
              <p className="muted">
                {t(
                  "This release includes the core operational workflows. Warehouse, safety, quality, finances, and live video analytics are planned for later versions.",
                )}
              </p>
            </div>
          ) : modal.type === "detail" && modalRecord ? (
            <RecordDetail
              record={modalRecord}
              workspace={workspace}
              act={act}
              open={open}
            />
          ) : (
            <RecordForm
              key={modal.type + modal.id + modal.projectId}
              type={modal.type}
              record={modalRecord}
              workspace={workspace}
              project={modal.projectId || project}
              onSaved={async () => {
                await reload();
                close();
                setToast({ text: t("Saved to your workspace") });
              }}
            />
          )}
        </Modal>
      )}
      {toast && (
        <div
          role={toast.error ? "alert" : "status"}
          className={"toast " + (toast.error ? "error" : "")}
        >
          {toast.error ? <CircleAlert size={19} /> : <CheckCircle2 size={19} />}
          <span>{toast.text}</span>
          <button
            aria-label={t("Dismiss notification")}
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function Auth({
  demo,
  error: initialError,
  onSignedIn,
}: {
  demo: boolean;
  error: string;
  onSignedIn: () => Promise<void>;
}) {
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(initialError);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(register ? "/auth/register" : "/auth/login", "POST", data);
      await onSignedIn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-screen">
      <section className="auth-story">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" />
          <span>siteflow.</span>
        </a>
        <div>
          <span className="eyebrow">{t("CONSTRUCTION MANAGEMENT")}</span>
          <h1>
            {t("Your sites,")}
            <br />
            {t("under control.")}
          </h1>
          <p>
            {t("Daily reports, site teams, and procurement.")}
            <br />
            {t("One workspace for the whole project.")}
          </p>
        </div>
        <small>{t("THE DIGITAL CONTROL CENTER FOR CONSTRUCTION")}</small>
      </section>
      <section className="auth-form">
        <div>
          <span className="eyebrow">{t("WELCOME TO SITEFLOW")}</span>
          <h2>
            {register ? t("Create your workspace") : t("Sign in to Siteflow")}
          </h2>
          <p>
            {register
              ? t("Create a company workspace to get started.")
              : t("Sign in to see what’s happening on site.")}
          </p>
          <form onSubmit={submit}>
            <p>{t("All fields are required.")}</p>
            {register && (
              <>
                <label>
                  {t("Your name")}
                  <input name="name" required autoComplete="name" />
                </label>
                <label>
                  {t("Company name")}
                  <input name="company" required autoComplete="organization" />
                </label>
              </>
            )}
            <label>
              {t("Email address")}
              <input
                name="email"
                required
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
              />
            </label>
            <label>
              {t("Password")}
              <input
                name="password"
                type="password"
                required
                minLength={register ? 12 : 1}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={
                  register ? t("At least 12 characters") : t("Your password")
                }
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button" disabled={busy}>
              {busy ? <Spinner /> : <ArrowRight size={17} />}{" "}
              {register ? t("Create workspace") : t("Sign in")}
            </button>
          </form>
          <button
            className="text-button auth-toggle"
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register
              ? t("Already have an account? Sign in")
              : t("Create a company workspace")}
          </button>
          {demo && (
            <button
              className="button secondary demo-button"
              onClick={async () => {
                setBusy(true);
                try {
                  await api("/auth/demo", "POST", { role: "director" });
                  await onSignedIn();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy}
            >
              {t("Explore the demo workspace")}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
