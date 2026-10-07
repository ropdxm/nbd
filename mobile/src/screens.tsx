import { formatDate } from "../../shared/messages";
import { PhotoButton } from "./photos";
import { t, getLanguage, getLocale } from "./i18n";
import React, { useState, useEffect } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { type Client } from "./api";
import { type Composer } from "./forms";
import {
  type SiteRecord,
  type Workspace,
  allowedTransitions,
  can,
  pageAllowed,
  equipmentActions,
  sessionHours,
  label,
  managers,
  shortDate,
  time,
  today,
} from "./types";
import {
  Body,
  Button,
  Card,
  Choices,
  Empty,
  Heading,
  Field,
  Icon,
  Notice,
  Progress,
  Row,
  Section,
  Tag,
  colors,
  s,
  type IconName,
} from "./ui";

export type PageName =
  | "home"
  | "projects"
  | "reports"
  | "requests"
  | "more"
  | "workers"
  | "equipment"
  | "photos"
  | "cameras"
  | "activity"
  | "settings";
export interface ScreenProps {
  workspace: Workspace;
  client: Client;
  project: string;
  busy: boolean;
  navigate: (page: PageName) => void;
  detail: (record: SiteRecord) => void;
  compose: (composer: Composer) => void;
  run: (action: () => Promise<unknown>) => Promise<void>;
}
const scope = (p: ScreenProps, kind: string) =>
  p.workspace.records.filter(
    (r) =>
      r.kind === kind &&
      (!p.project || r.project_id === p.project || r.id === p.project),
  );
const projectName = (p: ScreenProps, id: string | null) =>
  p.workspace.records.find((r) => r.id === id)?.data.name || t("Project");
const onSite = (p: ScreenProps, worker: SiteRecord) =>
  p.workspace.records.find(
    (r) =>
      r.kind === "attendance" &&
      r.data.worker_id === worker.id &&
      r.status === "on_site",
  );
const dateText = () => formatDate(new Date(), getLanguage(), "full");
const listCard = { paddingTop: 0, paddingBottom: 0, gap: 0 };
export function Home(p: ScreenProps) {
  const workers = scope(p, "attendance").filter(
    (r) => r.status === "on_site",
  ).length;
  const reports = scope(p, "report").filter((r) => r.data.date === today());
  const requests = scope(p, "request").filter(
    (r) => !["closed", "rejected"].includes(r.status),
  );
  const urgent = requests
    .filter((r) => r.data.priority !== "normal")
    .sort(
      (a, b) =>
        (a.data.priority === "critical" ? -1 : 1) -
        (b.data.priority === "critical" ? -1 : 1),
    );
  const projects = scope(p, "project").filter((r) => r.status !== "completed");
  const idle = scope(p, "equipmentLog")
    .filter((r) => r.data.date === today())
    .reduce((sum, r) => sum + Number(r.data.idle_hours), 0);
  const missing = projects.filter(
    (site) =>
      !reports.some(
        (r) =>
          r.project_id === site.id &&
          ["submitted", "approved"].includes(r.status),
      ),
  );
  return (
    <>
      <Body muted style={{ fontSize: 12 }}>
        {dateText()}
      </Body>
      <View style={{ gap: 7 }}>
        <Heading large>{t("Today on site")}</Heading>
        <Body muted>
          {t("{count} active projects. Here’s where things stand.", {
            count: projects.length,
          })}
        </Body>
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("{count} workers on site", { count: workers })}
          onPress={() => p.navigate("workers")}
          style={{ flex: 1 }}
        >
          <Card>
            <Icon name="people-outline" color={colors.green} />
            <Heading large>{workers}</Heading>
            <Body muted style={{ fontSize: 12 }}>
              {t("Workers on site")}
            </Body>
          </Card>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("{count} open requests", {
            count: requests.length,
          })}
          onPress={() => p.navigate("requests")}
          style={{ flex: 1 }}
        >
          <Card>
            <Icon name="cube-outline" color={colors.accent} />
            <Heading large>{requests.length}</Heading>
            <Body muted style={{ fontSize: 12 }}>
              {t("Open requests")}
            </Body>
          </Card>
        </Pressable>
      </View>
      {can(p.workspace.user.role, "report") && (
        <Button
          icon="add-outline"
          title={t("Write today's report")}
          onPress={() => p.compose({ kind: "report" })}
        />
      )}
      <Section title={t("Needs attention")} />
      <Card style={listCard}>
        <Row
          icon="document-text-outline"
          title={t("{count} reports still needed", { count: missing.length })}
          detail={
            missing.length
              ? missing.map((r) => r.data.code).join(" · ")
              : t("All active sites have submitted a report.")
          }
          onPress={() => p.navigate("reports")}
        />
        <Row
          icon="time-outline"
          title={t("{hours} hours of equipment downtime", { hours: idle })}
          detail={t("Recorded today · tap to see the reasons")}
          onPress={() => p.navigate("equipment")}
          last
        />
      </Card>
      <Section
        title={t("Urgent requests")}
        action={t("View all")}
        onPress={() => p.navigate("requests")}
      />
      <Card style={listCard}>
        {urgent.slice(0, 3).map((r, i) => (
          <Row
            key={r.id}
            title={r.data.title}
            detail={t("{project} · needed {date}", {
              project: projectName(p, r.project_id),
              date: shortDate(r.data.deadline),
            })}
            right={<Tag value={r.data.priority} />}
            onPress={() => p.detail(r)}
            last={i === Math.min(urgent.length, 3) - 1}
          />
        ))}
        {!urgent.length && (
          <Empty
            title={t("No urgent requests")}
            description={t(
              "Your team's urgent and critical requests appear here.",
            )}
          />
        )}
      </Card>
      <Section
        title={t("Your projects")}
        action={t("View all")}
        onPress={() => p.navigate("projects")}
      />
      {projects.slice(0, 3).map((r) => (
        <ProjectCard key={r.id} record={r} onPress={() => p.detail(r)} />
      ))}
      {!projects.length && (
        <Empty
          title={t("Ready for your first project")}
          description={t(
            "Add a site to start keeping your team and daily work in one place.",
          )}
        />
      )}
    </>
  );
}
function ProjectCard({
  record: r,
  onPress,
}: {
  record: SiteRecord;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={r.data.name}
      onPress={onPress}
    >
      <Card>
        <View style={s.spread}>
          <Body
            muted
            style={{ fontSize: 11, fontWeight: "700", letterSpacing: 1 }}
          >
            {r.data.code}
          </Body>
          <Tag value={r.status} />
        </View>
        <View style={{ gap: 5 }}>
          <Heading>{r.data.name}</Heading>
          <Body muted style={{ fontSize: 12 }}>
            {r.data.location}
          </Body>
        </View>
        <Progress value={r.data.progress} planned={r.data.planned} />
      </Card>
    </Pressable>
  );
}
export function Projects(p: ScreenProps) {
  return (
    <>
      <Heading large>{t("Projects")}</Heading>
      <Body muted>{t("A clear view of every site.")}</Body>
      {can(p.workspace.user.role, "project") &&
        p.workspace.user.role !== "project_manager" && (
          <Button
            secondary
            icon="add-outline"
            title={t("New project")}
            onPress={() => p.compose({ kind: "project" })}
          />
        )}
      {scope(p, "project").map((r) => (
        <ProjectCard key={r.id} record={r} onPress={() => p.detail(r)} />
      ))}
      {!scope(p, "project").length && (
        <Empty
          title={t("No projects yet")}
          description={t("Projects assigned to you will appear here.")}
        />
      )}
    </>
  );
}
export function Records(p: ScreenProps & { kind: "report" | "request" }) {
  const [filter, setFilter] = useState("all");
  const reports = p.kind === "report";
  const records = scope(p, p.kind)
    .filter(
      (r) =>
        filter === "all" ||
        (filter === "urgent"
          ? r.data.priority !== "normal" &&
            !["closed", "rejected"].includes(r.status)
          : filter === "open"
            ? !["closed", "rejected"].includes(r.status)
            : r.status === filter),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <Heading large>{reports ? t("Daily reports") : t("Requests")}</Heading>
      <Body muted>
        {reports
          ? t("The day’s work, recorded and reviewed.")
          : t("What your sites need to keep moving.")}
      </Body>
      {can(p.workspace.user.role, p.kind) && (
        <Button
          icon="add-outline"
          title={reports ? t("New report") : t("New request")}
          onPress={() => p.compose({ kind: p.kind })}
        />
      )}
      <Choices
        label={t("Show")}
        value={filter}
        options={(reports
          ? ["all", "draft", "submitted", "approved", "rejected"]
          : ["all", "open", "urgent", "closed"]
        ).map((value) => ({ value, label: label(value) }))}
        onChange={setFilter}
      />
      {records.map((r) => (
        <Pressable
          accessibilityRole="button"
          key={r.id}
          onPress={() => p.detail(r)}
        >
          <Card>
            <View style={s.spread}>
              <Body muted style={{ fontSize: 12, flex: 1 }}>
                {projectName(p, r.project_id)}
              </Body>
              <Tag value={r.status} />
            </View>
            <Heading>{r.data.title}</Heading>
            {reports ? (
              <Body muted numberOfLines={2}>
                {r.data.completed}
              </Body>
            ) : (
              <View style={s.spread}>
                <Body>
                  {r.data.quantity} {t(r.data.unit)}
                </Body>
                <Tag value={r.data.priority} />
              </View>
            )}
            <View style={s.spread}>
              <Body muted style={{ fontSize: 12 }}>
                {reports
                  ? shortDate(r.data.date) + " · " + r.data.zone
                  : t("Needed {date}", { date: shortDate(r.data.deadline) })}
              </Body>
              <Icon name="arrow-forward" size={17} />
            </View>
          </Card>
        </Pressable>
      ))}
      {!records.length && (
        <Empty
          title={
            reports
              ? t("No reports in this view")
              : t("No requests in this view")
          }
          description={t("Try another filter or add a new record.")}
        />
      )}
      {!!records.length && <ExportButtons p={p} kind={p.kind} />}
    </>
  );
}
export function More(p: ScreenProps) {
  const links: [PageName, IconName, string, string][] = [
    [
      "workers",
      "people-outline",
      t("Workers"),
      t("Attendance and your site team"),
    ],
    [
      "equipment",
      "construct-outline",
      t("Equipment"),
      t("Check-ins, working hours and downtime"),
    ],
    [
      "photos",
      "images-outline",
      t("Site photos"),
      t("Before, during and after"),
    ],
    [
      "cameras",
      "videocam-outline",
      t("Cameras"),
      t("Open your site camera systems"),
    ],
    [
      "activity",
      "time-outline",
      t("Activity"),
      t("Changes across your workspace"),
    ],
    [
      "settings",
      "settings-outline",
      t("Account & connection"),
      t("Your profile and server"),
    ],
  ];
  return (
    <>
      <Heading large>{t("Your workspace")}</Heading>
      <Body muted>{p.workspace.company.name}</Body>
      <Card style={listCard}>
        {links
          .filter(
            ([page]) =>
              pageAllowed(p.workspace.user.role, page) &&
              !(page === "cameras" && p.workspace.features?.cameras === false),
          )
          .map(([page, icon, title, detail], i) => (
            <Row
              key={page}
              icon={icon}
              title={title}
              detail={detail}
              last={i === links.length - 1}
              onPress={() => p.navigate(page)}
            />
          ))}
      </Card>
    </>
  );
}
export function Workers(p: ScreenProps) {
  return (
    <>
      <Heading large>{t("Workers")}</Heading>
      <Body muted>{t("Attendance is recorded using server time.")}</Body>
      {can(p.workspace.user.role, "worker") && (
        <Button
          secondary
          icon="person-add-outline"
          title={t("Add worker")}
          onPress={() => p.compose({ kind: "worker" })}
        />
      )}
      {scope(p, "worker").map((w) => {
        const active = onSite(p, w),
          permitted =
            can(p.workspace.user.role, "attendance") &&
            (p.workspace.user.role !== "operator" ||
              w.data.user_id === p.workspace.user.id);
        return (
          <Card key={w.id}>
            <View style={s.spread}>
              <View style={{ flex: 1, gap: 4 }}>
                <Heading>{w.data.name}</Heading>
                <Body muted>{w.data.trade}</Body>
              </View>
              <Tag value={active ? "on_site" : "off_site"} />
            </View>
            <Body muted style={{ fontSize: 12 }}>
              {projectName(p, w.project_id)}
              {active
                ? " · " +
                  t("In at {time}", { time: time(active.data.check_in) })
                : ""}
            </Body>
            {permitted && (
              <Button
                title={active ? t("Check out") : t("Check in")}
                secondary={!!active}
                disabled={p.busy}
                onPress={() =>
                  p.compose({
                    kind: "attendance",
                    initial: {
                      worker_id: w.id,
                      project_id: w.project_id,
                      action: active ? "check_out" : "check_in",
                    },
                  })
                }
              />
            )}
            <PhotoButton
              client={p.client}
              photos={p.workspace.records
                .filter(
                  (a) => a.kind === "attendance" && a.data.worker_id === w.id,
                )
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .flatMap((a) =>
                  ["check_in_evidence", "check_out_evidence"]
                    .filter((key) => a.data[key])
                    .map((key) => ({
                      uri: `/api/evidence/${a.id}/${key}`,
                      caption: `${w.data.name} · ${shortDate(a.data.check_in)} · ${t(key === "check_in_evidence" ? "Check in" : "Check out")}`,
                    })),
                )}
            />
          </Card>
        );
      })}
      {!scope(p, "worker").length && (
        <Empty title={t("No workers registered")} />
      )}
      <ExportButtons p={p} kind="attendance" />
    </>
  );
}
export function Equipment(p: ScreenProps) {
  return (
    <>
      <Heading large>{t("Equipment")}</Heading>
      <Body muted>{t("See what’s working and what’s waiting.")}</Body>
      {can(p.workspace.user.role, "equipment") && (
        <Button
          secondary
          icon="add-outline"
          title={t("Add equipment")}
          onPress={() => p.compose({ kind: "equipment" })}
        />
      )}
      {scope(p, "equipment").map((e) => {
        const log = p.workspace.records.find(
          (r) =>
            r.kind === "equipmentLog" &&
            r.data.equipment_id === e.id &&
            r.data.date === today(),
        );
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => p.detail(e)}
            key={e.id}
          >
            <Card>
              <View style={s.spread}>
                <Heading>{e.data.name}</Heading>
                <Icon name="chevron-forward" size={17} />
              </View>
              <Body muted>
                {e.data.plate} · {projectName(p, e.project_id)}
              </Body>
              {log ? (
                <View style={s.spread}>
                  <Body>
                    {t("{hours} h worked", { hours: log.data.working_hours })}
                  </Body>
                  <Body
                    style={{
                      color: log.data.idle_hours ? colors.accent : colors.muted,
                    }}
                  >
                    {t("{hours} h idle", { hours: log.data.idle_hours })}
                  </Body>
                </View>
              ) : (
                <Body muted>{t("No working hours logged today")}</Body>
              )}
              {log?.data.reason ? <Notice>{log.data.reason}</Notice> : null}
            </Card>
          </Pressable>
        );
      })}
      {!scope(p, "equipment").length && (
        <Empty title={t("No equipment registered")} />
      )}
      <Body muted>{t("Recorded time")}</Body>
      <ExportButtons p={p} kind="equipmentSession" />
      <Body muted>{t("Manual hours")}</Body>
      <ExportButtons p={p} kind="equipmentLog" />
    </>
  );
}
export function Photos(p: ScreenProps) {
  return (
    <>
      <Heading large>{t("Site photos")}</Heading>
      <Body muted>{t("Keep a visual record of the work.")}</Body>
      {can(p.workspace.user.role, "photo") && (
        <Button
          icon="camera-outline"
          title={t("Add a photo")}
          onPress={() => p.compose({ kind: "photo" })}
        />
      )}
      {scope(p, "photo").map((r) => (
        <Card key={r.id}>
          <PhotoButton
            client={p.client}
            photos={[{ uri: r.data.url, caption: r.data.caption }]}
          />
          <View style={s.spread}>
            <Body style={{ flex: 1, fontWeight: "600" }}>{r.data.caption}</Body>
            <Tag value={r.data.stage} />
          </View>
          <Body muted style={{ fontSize: 12 }}>
            {projectName(p, r.project_id)} · {shortDate(r.created_at)}
            {r.data.sample ? " · " + t("Sample photo") : ""}
          </Body>
        </Card>
      ))}
      {!scope(p, "photo").length && (
        <Empty
          title={t("No photos yet")}
          description={t(
            "Take a photo on site or choose one from your library.",
          )}
        />
      )}
    </>
  );
}
export function Cameras(p: ScreenProps) {
  return (
    <>
      <Heading large>{t("Cameras")}</Heading>
      <Body muted>
        {t("Camera feeds open in your provider’s app or browser.")}
      </Body>
      {can(p.workspace.user.role, "camera") && (
        <Button
          secondary
          title={t("Add camera link")}
          icon="add-outline"
          onPress={() => p.compose({ kind: "camera" })}
        />
      )}
      {scope(p, "camera").map((r) => (
        <Card key={r.id}>
          <Icon name="videocam-outline" />
          <Heading>{r.data.name}</Heading>
          <Body muted>
            {projectName(p, r.project_id)} · {r.data.zone}
          </Body>
          {r.data.url ? (
            <Button
              title={t("Open camera")}
              secondary
              icon="open-outline"
              onPress={() => p.run(() => Linking.openURL(r.data.url))}
            />
          ) : (
            <Notice>{t("No camera link configured yet.")}</Notice>
          )}
          {can(p.workspace.user.role, "camera") && (
            <Button
              secondary
              title={t("Edit link")}
              onPress={() => p.compose({ kind: "camera", record: r })}
            />
          )}
        </Card>
      ))}
      {!scope(p, "camera").length && (
        <Empty title={t("No cameras connected")} />
      )}
    </>
  );
}
export function Activity(p: ScreenProps) {
  const [entries, setEntries] = useState(p.workspace.activity);
  const [offset, setOffset] = useState<number | null>(0);
  return (
    <>
      <Heading large>{t("Activity")}</Heading>
      <Body muted>{t("Recent changes visible to your account.")}</Body>
      <Card style={listCard}>
        {entries.map((a, i) => (
          <Row
            key={a.id}
            icon="checkmark-circle-outline"
            title={label(a.action)}
            detail={t("{name} · {date} at {time}", {
              name: a.user_name,
              date: shortDate(a.created_at),
              time: time(a.created_at),
            })}
            last={i === entries.length - 1}
          />
        ))}
        {!entries.length && <Empty title={t("No activity yet")} />}
      </Card>
      {["director", "admin", "it"].includes(p.workspace.user.role) &&
        offset !== null && (
          <Button
            title={t("Load more")}
            disabled={p.busy}
            onPress={() =>
              p.run(async () => {
                const result = await p.client.request(
                  "/audit?offset=" + offset,
                );
                setEntries((old) =>
                  offset === 0 ? result.rows : [...old, ...result.rows],
                );
                setOffset(result.next_offset);
              })
            }
          />
        )}
    </>
  );
}
export function Detail(p: ScreenProps & { record: SiteRecord }) {
  const r = p.record,
    d = r.data,
    user = p.workspace.user;
  const transitions = allowedTransitions(r, user);
  const info = (title: string, value: any) =>
    value !== undefined && value !== null && String(value).length > 0 ? (
      <View key={title} style={{ gap: 5 }}>
        <Body muted style={{ fontSize: 12 }}>
          {title}
        </Body>
        <Body>{String(value)}</Body>
      </View>
    ) : null;
  const canEdit =
    can(user.role, r.kind) &&
    (r.kind === "project" ||
      (r.kind === "report" &&
        ["draft", "rejected"].includes(r.status) &&
        (managers.includes(user.role) || r.created_by === user.id)) ||
      (r.kind === "request" && ["new", "accepted"].includes(r.status)));
  const equipmentPermission =
    can(user.role, "equipmentLog") &&
    (user.role !== "operator" || d.operator_id === user.id);
  const equipmentActive = p.workspace.records.find(
    (a) =>
      a.kind === "equipmentSession" &&
      a.data.equipment_id === r.id &&
      a.status === "on_site",
  );
  function transition(status: string) {
    if (status === "rejected") {
      p.compose({ kind: "reject", record: r });
      return;
    }
    Alert.alert(
      label(status),
      t("Confirm status: {status}?", { status: label(status) }),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Confirm"),
          onPress: () =>
            p.run(() =>
              p.client.request(`/records/${r.id}/status`, "POST", {
                status,
                version: r.version,
              }),
            ),
        },
      ],
    );
  }
  return (
    <>
      <Tag value={r.status} />
      <Heading large>{d.name || d.title}</Heading>
      {r.project_id && <Body muted>{projectName(p, r.project_id)}</Body>}
      {r.kind === "project" && (
        <>
          <Progress value={d.progress} planned={d.planned} />
          <Card>
            {info(t("Location"), d.location)}
            {info(t("Project manager"), d.manager)}
            {info(t("Target completion"), shortDate(d.end_date))}
            {info(t("About this project"), d.description)}
          </Card>
          <ProjectGantt p={p} projectId={r.id} />
          <ProductionJournal p={p} projectId={r.id} />
          {can(user.role, "report") && <Button
            title={t("Write a report")}
            onPress={() => p.compose({ kind: "report", initial: { project_id: r.id } })}
          />}
          {can(user.role, "request") && (
            <Button
              secondary
              title={t("New purchase request")}
              onPress={() =>
                p.compose({ kind: "request", initial: { project_id: r.id } })
              }
            />
          )}
        </>
      )}
      {r.kind === "report" && (
        <>
          <Body muted>
            {shortDate(d.date)} · {d.zone} ·{" "}
            {t("{count} workers", { count: d.workers })}
          </Body>
          <Card>
            {info(t("Completed work"), d.completed)}
            {info(t("Equipment"), d.equipment)}
            {info(t("Materials"), d.materials)}
            {info(t("Problems and delays"), d.problems)}
            {info(t("Weather"), d.weather)}
            {info(t("Acknowledged by"), d.signature)}
          </Card>
          <Section title={t("Original site notes")} />
          <Body>{d.raw_text}</Body>
          {d.analysis?.summary && <Notice>{d.analysis.summary}</Notice>}
          {can(user.role, "photo") && (
            <Button
              secondary
              title={t("Attach a photo")}
              icon="camera-outline"
              onPress={() =>
                p.compose({
                  kind: "photo",
                  initial: { project_id: r.project_id, report_id: r.id },
                })
              }
            />
          )}
          <PhotoButton
            client={p.client}
            photos={p.workspace.records
              .filter((a) => a.kind === "photo" && a.data.report_id === r.id)
              .map((a) => ({ uri: a.data.url, caption: a.data.caption }))}
          />
          <ExportButtons p={p} kind="report" id={r.id} />
        </>
      )}
      {r.kind === "request" && (
        <>
          <Tag value={d.priority} />
          <Card>
            {info(t("Quantity"), `${d.quantity} ${t(d.unit)}`)}
            {info(t("Category"), label(d.category))}
            {info(t("Needed by"), shortDate(d.deadline))}
            {info(t("Responsible"), d.responsible)}
            {info(t("Details"), d.description)}
          </Card>
          <Section title={t("Comments")} />
          {p.workspace.records
            .filter((a) => a.kind === "comment" && a.data.request_id === r.id)
            .map((a) => (
              <Card key={a.id}>
                <Body>{a.data.body}</Body>
                <Body muted style={{ fontSize: 12 }}>
                  {shortDate(a.created_at)} · {time(a.created_at)}
                </Body>
              </Card>
            ))}
          {can(user.role, "request") && (
            <Button
              secondary
              title={t("Add comment")}
              icon="chatbubble-outline"
              onPress={() => p.compose({ kind: "comment", record: r })}
            />
          )}
          <ExportButtons p={p} kind="request" id={r.id} />
        </>
      )}
      {r.kind === "equipment" && (
        <>
          <Card>
            {info(t("Type"), d.type)}
            {info(t("Registration"), d.plate)}
            {info(t("Operator"), d.operator)}
            <Tag value={equipmentActive ? "on_site" : "off_site"} />
          </Card>
          {can(user.role, "equipment") && (
            <Button
              secondary
              title={t("Edit")}
              onPress={() => p.compose({ kind: "equipment", record: r })}
            />
          )}
          {equipmentPermission && (
            <>
              {(equipmentActive
                ? equipmentActions(equipmentActive.data.state)
                : ["check_in"]
              ).map((action) => (
                <Button
                  key={action}
                  title={label(action)}
                  secondary
                  onPress={() =>
                    p.compose({
                      kind: "equipmentCheck",
                      initial: {
                        equipment_id: r.id,
                        equipment_name: d.name,
                        project_id: r.project_id,
                        action,
                      },
                    })
                  }
                />
              ))}
              {equipmentActive && (
                <Body>
                  {label(equipmentActive.data.state || "arrived")} ·{" "}
                  {time(
                    equipmentActive.data.state_since ||
                      equipmentActive.data.check_in,
                  )}
                </Body>
              )}
              <Button
                title={t("Log working hours")}
                onPress={() =>
                  p.compose({
                    kind: "equipmentLog",
                    initial: { equipment_id: r.id, equipment_name: d.name },
                  })
                }
              />
            </>
          )}
          <Section title={t("Equipment timeline")} />
          {p.workspace.records
            .filter(
              (a) =>
                a.kind === "equipmentSession" && a.data.equipment_id === r.id,
            )
            .map((a) => (
              <Card key={a.id}>
                <Body>
                  {shortDate(a.data.check_in)} · {t("Recorded time")}
                </Body>
                <Body>
                  {t("{worked} h worked · {idle} h idle", sessionHours(a))}
                </Body>
              </Card>
            ))}
          {p.workspace.records
            .filter(
              (a) =>
                a.kind === "equipmentEvent" && a.data.equipment_id === r.id,
            )
            .map((a) => (
              <Card key={a.id}>
                <Heading>{label(a.data.action)}</Heading>
                <Body>
                  {shortDate(a.created_at)} · {time(a.created_at)}
                </Body>
                {!!a.data.reason && <Body>{a.data.reason}</Body>}
                <PhotoButton
                  client={p.client}
                  photos={[
                    {
                      uri: `/api/evidence/${a.id}/evidence`,
                      caption: label(a.data.action),
                    },
                  ]}
                />
              </Card>
            ))}
          <Section title={t("Working hours")} />
          {p.workspace.records
            .filter(
              (a) => a.kind === "equipmentLog" && a.data.equipment_id === r.id,
            )
            .map((a) => (
              <Card key={a.id}>
                <Body style={{ fontWeight: "600" }}>
                  {shortDate(a.data.date)}
                </Body>
                <Body>
                  {t("{worked} h worked · {idle} h idle", {
                    worked: a.data.working_hours,
                    idle: a.data.idle_hours,
                  })}
                </Body>
                {a.data.reason && <Body muted>{a.data.reason}</Body>}
              </Card>
            ))}
        </>
      )}
      {r.kind === "report" && d.ai_result && (
        <Card>
          <Heading>{t("Report assistant")}</Heading>
          <Body muted style={{ fontSize: 12 }}>
            {d.ai_provider === "local_rules"
              ? t("Local rules · no language model")
              : d.ai_provider === "deepseek"
                ? `DeepSeek · ${t("AI draft reviewed by the report author")}`
                : t("AI draft reviewed by the report author")}
          </Body>
          <Body>{d.ai_result.summary}</Body>
          {d.ai_result.risks?.map((risk: string, index: number) => (
            <Notice key={index}>{risk}</Notice>
          ))}
          {d.ai_result.suggested_request && can(user.role, "request") && (
            <Button
              secondary
              title={t("Review suggested purchase request")}
              onPress={() =>
                p.compose({
                  kind: "request",
                  initial: {
                    project_id: r.project_id,
                    title: d.ai_result.suggested_request,
                    priority: "urgent",
                    description: t(
                      "Suggested from daily report: {title}. Confirm the item, quantity and deadline before submitting.",
                      { title: d.title },
                    ),
                  },
                })
              }
            />
          )}
        </Card>
      )}
      {d.rejection_reason && r.status === "rejected" && (
        <Notice error>{d.rejection_reason}</Notice>
      )}
      {d.approved_at && (
        <Notice>
          {t(
            "Approved on {date} at {time}. Approver and time are saved in the record.",
            { date: shortDate(d.approved_at), time: time(d.approved_at) },
          )}
        </Notice>
      )}
      {canEdit && (
        <Button
          secondary
          title={t("Edit details")}
          icon="create-outline"
          onPress={() => p.compose({ kind: r.kind, record: r })}
        />
      )}
      {transitions.map((status) => (
        <Button
          key={status}
          title={
            (
              {
                submitted: t("Submit for review"),
                approved: t("Approve"),
                rejected: t("Reject with reason"),
                accepted: t("Accept request"),
                in_procurement: t("Start procurement"),
                purchased: t("Mark purchased"),
                in_delivery: t("Mark in delivery"),
                delivered: t("Confirm delivery"),
                closed: t("Close request"),
              } as Record<string, string>
            )[status] || label(status)
          }
          secondary={status === "rejected"}
          danger={status === "rejected"}
          disabled={p.busy}
          onPress={() => transition(status)}
        />
      ))}
    </>
  );
}
function ProjectGantt({ p, projectId }: { p: ScreenProps; projectId: string }) {
  const tasks = p.workspace.records
    .filter((r) => r.kind === "task" && r.project_id === projectId)
    .sort((a, b) => a.data.start_date.localeCompare(b.data.start_date));
  const start = tasks.length
    ? Math.min(...tasks.map((r) => Date.parse(r.data.start_date + "T00:00:00Z")))
    : 0;
  const end = tasks.length
    ? Math.max(...tasks.map((r) => Date.parse(r.data.end_date + "T00:00:00Z"))) + 86400000
    : 0;
  const days = Math.max(1, Math.ceil((end - start) / 86400000));
  const width = Math.max(300, Math.min(1400, days * 15));
  const position = (date: string) =>
    ((Date.parse(date + "T00:00:00Z") - start) / Math.max(1, end - start)) * width;
  return (
    <Card>
      <Heading>{t("Project Gantt chart")}</Heading>
      <Body muted>{t("Tasks, dates, milestones and actual progress")}</Body>
      {can(p.workspace.user.role, "task") && (
        <Button secondary title={t("Add schedule task")} onPress={() => p.compose({ kind: "task", initial: { project_id: projectId } })} />
      )}
      {!tasks.length ? <Body muted>{t("Add tasks to build the timeline.")}</Body> : (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ width, gap: 12, paddingBottom: 8 }}>
            <View style={s.spread}>
              <Body muted>{shortDate(new Date(start).toISOString())}</Body>
              <Body muted>{shortDate(new Date(end - 86400000).toISOString())}</Body>
            </View>
            {tasks.map((task) => {
              const left = position(task.data.start_date);
              const right = position(task.data.end_date) + width / days;
              const barWidth = Math.max(9, right - left);
              return (
                <Pressable key={task.id} accessibilityRole="button" onPress={() => can(p.workspace.user.role, "task") && p.compose({ kind: "task", record: task })} style={{ gap: 5 }}>
                  <View style={s.spread}>
                    <Body numberOfLines={1} style={{ flex: 1 }}>{task.data.title}{task.data.milestone ? " ◆" : ""}</Body>
                    <Body muted>{task.data.progress}%</Body>
                  </View>
                  <View style={{ height: 17, backgroundColor: colors.background, borderRadius: 5 }}>
                    <View style={{ position: "absolute", left, width: barWidth, height: 17, borderRadius: 5, backgroundColor: colors.greenSoft, overflow: "hidden" }}>
                      <View style={{ width: `${task.data.progress}%`, height: 17, backgroundColor: colors.green }} />
                    </View>
                  </View>
                  <Body muted style={{ fontSize: 11 }}>{shortDate(task.data.start_date)} — {shortDate(task.data.end_date)}</Body>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
    </Card>
  );
}

function ProductionJournal({ p, projectId }: { p: ScreenProps; projectId: string }) {
  const reports = p.workspace.records
    .filter((r) => r.kind === "report" && r.project_id === projectId && r.status === "approved")
    .sort((a, b) => a.data.date.localeCompare(b.data.date));
  return (
    <Card>
      <Heading>{t("Production journal")}</Heading>
      <Body muted>{t("Approved daily reports form the journal for this project.")}</Body>
      <View style={s.horizontal}>
        {(["pdf", "xlsx"] as const).map((format) => <View key={format} style={{ flex: 1 }}><Button secondary title={format === "pdf" ? t("Share PDF") : t("Share Excel")} onPress={() => p.run(() => p.client.shareExport("journal", format, projectId))} /></View>)}
      </View>
      {reports.map((report, index) => {
        const j = report.data.journal || {};
        return <Pressable key={report.id} accessibilityRole="button" onPress={() => p.detail(report)} style={{ gap: 5, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }}>
          <Body style={{ fontWeight: "600" }}>{index + 1}. {shortDate(report.data.date)} · {j.description || report.data.completed}</Body>
          <Body muted>{[j.quantity == null ? "" : `${j.quantity} ${j.unit || ""}`, j.crew, j.materials].filter(Boolean).join(" · ")}</Body>
          {!!j.supervisor && <Body muted>{t("Supervising technical staff")}: {j.supervisor}</Body>}
          {!!j.inspection_notes && <Body muted>{t("Inspection remarks")}: {j.inspection_notes}</Body>}
        </Pressable>;
      })}
      {!reports.length && <Body muted>{t("No approved journal entries yet.")}</Body>}
    </Card>
  );
}

function ExportButtons({
  p,
  kind,
  id = "",
}: {
  p: ScreenProps;
  kind: string;
  id?: string;
}) {
  return (
    <View style={s.horizontal}>
      {(["pdf", "xlsx"] as const).map((format) => (
        <View key={format} style={{ flex: 1 }}>
          <Button
            secondary
            disabled={p.busy}
            icon="share-outline"
            title={format === "pdf" ? t("Share PDF") : t("Share Excel")}
            onPress={() =>
              p.run(() => p.client.shareExport(kind, format, p.project, id))
            }
          />
        </View>
      ))}
    </View>
  );
}

export function Team(p: ScreenProps) {
  const [users, setUsers] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [error, setError] = useState("");
  const permitted = ["director", "admin", "it"].includes(p.workspace.user.role);
  const reload = () =>
    p.client
      .request("/users")
      .then(setUsers)
      .catch((e) => setError(e.message));
  useEffect(() => {
    if (permitted) void reload();
  }, [p.workspace.user.id]);
  if (!permitted) return null;
  const change = (key: string, value: any) =>
    setEditing((old: any) => ({ ...old, [key]: value }));
  return (
    <Card>
      <Heading>{t("Your team")}</Heading>
      {p.workspace.user.role === "admin" && (
        <>
          <Heading>{t("Company modules")}</Heading>
          {(["cameras", "assistant"] as const).map((key) => (
            <Button
              key={key}
              secondary
              disabled={p.busy}
              title={
                (p.workspace.features?.[key] !== false ? "✓ " : "○ ") +
                t(key === "cameras" ? "Site cameras" : "Report assistant")
              }
              onPress={() =>
                p.run(() =>
                  p.client.request("/features", "PATCH", {
                    cameras: p.workspace.features?.cameras !== false,
                    assistant: p.workspace.features?.assistant !== false,
                    [key]: p.workspace.features?.[key] === false,
                  }),
                )
              }
            />
          ))}
        </>
      )}
      {error && <Notice>{error}</Notice>}
      {users.map((u) => (
        <View key={u.id} style={{ gap: 8 }}>
          <Body>
            {u.name} · {label(u.role)}
            {u.disabled ? " · " + t("Disabled") : ""}
          </Body>
          {u.id !== p.workspace.user.id &&
            u.role !== "director" &&
            (p.workspace.user.role === "director" || u.role !== "admin") && (
              <Button
                secondary
                title={t("Edit employee")}
                onPress={() => setEditing({ ...u, disabled: !!u.disabled })}
              />
            )}
        </View>
      ))}
      <Button
        secondary
        title={t("Add team member")}
        onPress={() =>
          setEditing({
            name: "",
            email: "",
            password: "",
            role: "foreman",
            project_ids: [],
            disabled: false,
          })
        }
      />
      {editing && (
        <View style={{ gap: 12 }}>
          <Field
            required
            label={t("Full name")}
            value={editing.name}
            onChangeText={(v) => change("name", v)}
          />
          {!editing.id && (
            <>
              <Field
                required
                label={t("Email")}
                value={editing.email}
                autoCapitalize="none"
                onChangeText={(v) => change("email", v)}
              />
              <Field
                required
                label={t("Temporary password (12+ characters)")}
                value={editing.password}
                secureTextEntry
                onChangeText={(v) => change("password", v)}
              />
            </>
          )}
          <Choices
            required
            label={t("Role")}
            value={editing.role}
            options={[
              "foreman",
              "project_manager",
              "procurement",
              "operator",
              "it",
              ...(p.workspace.user.role === "director"
                ? ["admin", "director"]
                : []),
            ].map((value) => ({ value, label: label(value) }))}
            onChange={(v) => change("role", v)}
          />
          <Heading>{t("Assigned projects")}</Heading>
          {p.workspace.records
            .filter((r) => r.kind === "project")
            .map((r) => (
              <Button
                key={r.id}
                secondary
                title={
                  (editing.project_ids.includes(r.id) ? "✓ " : "○ ") +
                  r.data.name
                }
                onPress={() =>
                  change(
                    "project_ids",
                    editing.project_ids.includes(r.id)
                      ? editing.project_ids.filter((id: string) => id !== r.id)
                      : [...editing.project_ids, r.id],
                  )
                }
              />
            ))}
          {editing.id && (
            <Button
              secondary
              title={(editing.disabled ? "✓ " : "○ ") + t("Disable account")}
              onPress={() => change("disabled", !editing.disabled)}
            />
          )}
          <Button
            title={t("Save changes")}
            disabled={p.busy}
            onPress={() =>
              p.run(async () => {
                await p.client.request(
                  editing.id ? "/users/" + editing.id : "/users",
                  editing.id ? "PATCH" : "POST",
                  editing,
                );
                setEditing(null);
                await reload();
              })
            }
          />
          <Button
            secondary
            title={t("Cancel")}
            onPress={() => setEditing(null)}
          />
        </View>
      )}
    </Card>
  );
}
