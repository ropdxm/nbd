import { t, getLanguage, getLocale } from "./i18n";
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  X,
  ArrowRight,
  Building2,
  MapPin,
  MoreHorizontal,
  SearchX,
  LoaderCircle,
} from "lucide-react";
import { label, shortDate, type SiteRecord } from "./types";

export function Badge({ status }: { status: string }) {
  return (
    <span className={"badge badge-" + status}>
      <i />
      {label(status)}
    </span>
  );
}
export function Avatar({
  name,
  size = "small",
}: {
  name: string;
  size?: string;
}) {
  return (
    <span className={"avatar " + size}>
      {name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function Empty({
  title = t("Nothing here yet"),
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <SearchX size={30} />
      <h3>{title}</h3>
      <p>
        {children ||
          t("Try a different project or search, or add your first record.")}
      </p>
    </div>
  );
}
export function Spinner() {
  return <LoaderCircle size={18} className="spin" />;
}
export function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          last.focus();
          e.preventDefault();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          first.focus();
          e.preventDefault();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            aria-label={t("Close dialog")}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="modal-content">{children}</div>
      </div>
    </div>
  );
}
export function SectionHead({
  title,
  sub,
  action,
  onAction,
}: {
  title: string;
  sub?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action && (
        <button className="text-button" onClick={onAction}>
          {action}
          <ArrowRight size={15} />
        </button>
      )}
    </div>
  );
}
export function ProjectCard({
  project,
  workers,
  onClick,
}: {
  project: SiteRecord;
  workers: number;
  onClick: () => void;
}) {
  const p = project.data;
  return (
    <button className="project-card" onClick={onClick}>
      <div className="project-cover">
        {p.image ? (
          <img src={p.image} alt="" loading="lazy" />
        ) : (
          <div className="project-placeholder">
            <Building2 size={60} />
          </div>
        )}
        <span className="project-code">{p.code}</span>
        <span className="project-go">
          <ArrowUpRight size={18} />
        </span>
      </div>
      <div className="project-card-body">
        <div className="project-card-title">
          <h3>{p.name}</h3>
          <ArrowUpRight size={18} />
        </div>
        <p className="location">
          <MapPin size={12} />
          {p.location}
        </p>
        <div className="progress-label">
          <span>{t("Overall progress")}</span>
          <strong>{p.progress}%</strong>
        </div>
        <div className="progress-track">
          <i style={{ width: p.progress + "%" }} />
        </div>
        <div className="project-meta">
          <Badge status={project.status} />
          <span>{t("{count} on site", { count: workers })}</span>
        </div>
        <div className="project-footer">
          <span className="manager">
            <Avatar name={p.manager} />
            {p.manager.split(" ")[0]}
          </span>
          <span>{t("Due {date}", { date: shortDate(p.end_date) })}</span>
        </div>
      </div>
    </button>
  );
}
export function Field({
  label: caption,
  children,
  wide = false,
  required,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  required?: boolean;
}) {
  const mustFill =
    required ??
    Children.toArray(children).some(
      (child) =>
        isValidElement<{ required?: boolean }>(child) && child.props.required,
    );
  return (
    <label className={"field " + (wide ? "field-wide" : "")}>
      <span>
        {caption}
        <small
          aria-hidden="true"
          style={{ float: "right", fontWeight: 400, color: "#737870" }}
        >
          {t(mustFill ? "Required" : "Optional")}
        </small>
      </span>
      {Children.map(children, (child) =>
        isValidElement<{ "aria-label"?: string; "aria-description"?: string }>(
          child,
        ) && ["input", "select", "textarea"].includes(String(child.type))
          ? cloneElement(child, {
              "aria-label": child.props["aria-label"] || caption,
              "aria-description": t(mustFill ? "Required" : "Optional"),
            })
          : child,
      )}
    </label>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return <div className="notice">{children}</div>;
}
