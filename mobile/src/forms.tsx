import { t, getLanguage, getLocale } from "./i18n";
import React, { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { Client } from "./api";
import { type SiteRecord, type Workspace, label, today } from "./types";
import { Body, Button, Card, Choices, Field, Heading, Notice, s } from "./ui";
import {
  occupations,
  weatherStates,
  numericRules,
  fieldLimit,
  prepareForm,
  isRequiredField,
} from "../../shared/form-rules";
import { MAX_PHOTO_BYTES, base64Bytes } from "../../shared/photo-rules";
import { PhotoButton } from "./photos";

export type Composer = {
  kind: string;
  record?: SiteRecord;
  initial?: Record<string, any>;
};
export function Form({
  composer,
  workspace,
  project,
  client,
  onSaved,
  onDirty,
  onBusy,
}: {
  composer: Composer;
  workspace: Workspace;
  project: string;
  client: Client;
  onSaved: (record?: SiteRecord) => void;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { kind, record, initial = {} } = composer;
  const projects = workspace.records.filter((r) => r.kind === "project");
  const [values, setValues] = useState<Record<string, any>>({
    project_id: record?.project_id || project || projects[0]?.id || "",
    name: "",
    title: "",
    start_date: today(),
    milestone: false,
    location: "",
    code: "",
    description: "",
    manager: workspace.user.name,
    end_date: today(),
    progress: "0",
    planned: "0",
    budget: "0",
    date: today(),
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
    analysis_id: null,
    category: "material",
    priority: "normal",
    quantity: "1",
    unit: "pcs",
    deadline: today(),
    responsible: "",
    trade: "",
    email: "",
    phone: "",
    type: "",
    plate: "",
    operator: "",
    equipment_id: "",
    working_hours: "0",
    idle_hours: "0",
    reason: "",
    action: "check_in",
    caption: "",
    stage: "during",
    report_id: "",
    data_url: "",
    url: "",
    provider: "NVR",
    body: "",
    ...record?.data,
    ...initial,
  });
  const [team, setTeam] = useState<any[]>([]);
  const [customOptions, setCustomOptions] = useState<Record<string, boolean>>(
    {},
  );
  useEffect(() => {
    if (["director", "admin", "project_manager"].includes(workspace.user.role))
      client
        .request("/users")
        .then(setTeam)
        .catch(() => {});
  }, []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [analysis, setAnalysis] = useState<any>(null),
    [credentials, setCredentials] = useState<{email:string;temporary_password:string}|null>(null);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy]);
  const draftKey = `siteflow.mobile.draft:${client.endpoint}:${workspace.user.id}:${initial.project_id || project || projects[0]?.id || "all"}`;
  const [draftReady, setDraftReady] = useState(kind !== "report" || !!record);
  const [restored, setRestored] = useState(false);
  const saved = useRef(false);
  useEffect(() => {
    if (kind !== "report" || record) return;
    let live = true;
    AsyncStorage.getItem(draftKey)
      .then((text) => {
        if (live && text) {
          const draft = JSON.parse(text);
          if (projects.some((p) => p.id === draft.project_id)) {
            setValues(draft);
            setRestored(true);
          }
        }
      })
      .catch(() => {
        if (live) setError(t("The saved draft could not be opened."));
      })
      .finally(() => {
        if (live) setDraftReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!draftReady || kind !== "report" || record || saved.current) return;
    // Store text only. Photo uploads and attendance are online operations.
    AsyncStorage.setItem(draftKey, JSON.stringify(values)).catch(() =>
      setError(
        t(
          "This phone could not save the draft locally. Keep the form open until you save it.",
        ),
      ),
    );
  }, [values, draftReady]);
  const update = (key: string, value: any) => {
    onDirty(true);
    setError("");
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(["raw_text", "project_id"].includes(key)
        ? { analysis_id: null }
        : {}),
    }));
    if (["raw_text", "project_id"].includes(key)) setAnalysis(null);
  };
  const field = (
    key: string,
    title: string,
    options: {
      multiline?: boolean;
      numeric?: boolean;
      placeholder?: string;
      readonly?: boolean;
      required?: boolean;
    } = {},
  ) => (
    <Field
      key={key}
      label={title}
      required={options.required ?? isRequiredField(kind, key, values)}
      value={String(values[key] ?? "")}
      onChangeText={(text) => update(key, text)}
      editable={!busy && !options.readonly}
      multiline={options.multiline}
      selectTextOnFocus={!!options.numeric}
      maxLength={options.numeric ? 20 : fieldLimit(key)}
      keyboardType={
        key === "phone"
          ? "phone-pad"
          : key === "email"
            ? "email-address"
            : options.numeric
              ? "decimal-pad"
              : "default"
      }
      placeholder={
        options.placeholder ||
        (key === "phone"
          ? "+77012345678"
          : numericRules[key]
            ? `${numericRules[key].min}–${numericRules[key].max}`
            : undefined)
      }
      autoCapitalize={["url", "email"].includes(key) ? "none" : "sentences"}
      autoCorrect={!["url", "email"].includes(key)}
    />
  );
  const choices = (key: string, title: string, options: string[]) => (
    <Choices
      label={title}
      required={isRequiredField(kind, key, values)}
      value={values[key]}
      options={options.map((value) => ({ value, label: label(value) }))}
      onChange={(value) => {
        if (!busy) update(key, value);
      }}
    />
  );
  const selector = (key: string, title: string, options: string[]) => {
    const custom =
      customOptions[key] ||
      (!!values[key] && !options.some((v) => t(v) === values[key]));
    return (
      <View style={{ gap: 8 }}>
        <Choices
          label={title}
          required={isRequiredField(kind, key, values)}
          value={custom ? "__other" : values[key] || ""}
          options={[
            { value: "", label: "—" },
            ...options.map((v) => ({ value: t(v), label: t(v) })),
            { value: "__other", label: t("Other") },
          ]}
          onChange={(v) => {
            if (!busy) {
              setCustomOptions((prev) => ({ ...prev, [key]: v === "__other" }));
              update(key, v === "__other" ? "" : v);
            }
          }}
        />
        {custom && field(key, t("Specify other"), { required: true })}
      </View>
    );
  };
  const journalField = (key: string, title: string, numeric = false) => (
    <Field
      key={key}
      label={title}
      value={String(values.journal?.[key] ?? "")}
      onChangeText={(text) =>
        update("journal", { ...values.journal, [key]: text })
      }
      editable={!busy}
      keyboardType={numeric ? "decimal-pad" : "default"}
      selectTextOnFocus={numeric}
      maxLength={numeric ? 20 : 1000}
    />
  );
  async function pickPhoto(camera: boolean) {
    setBusy(true);
    setError("");
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted)
          throw new Error(
            t(
              "Camera permission is needed to take a photo. You can also choose a photo from your library.",
            ),
          );
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        quality: 1,
        allowsEditing: false,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      // Normalize HEIC from iPhones to JPEG; the stored upload is immutable.
      let photo;
      for (const size of [2400, 1800, 1200, 800]) {
        const context = ImageManipulator.manipulate(asset.uri);
        if (asset.width > size || asset.height > size)
          context.resize(
            asset.width >= asset.height ? { width: size } : { height: size },
          );
        const rendered = await context.renderAsync();
        photo = await rendered.saveAsync({
          format: SaveFormat.JPEG,
          compress: 0.78,
          base64: true,
        });
        if (photo.base64 && base64Bytes(photo.base64) <= MAX_PHOTO_BYTES) break;
      }
      if (!photo?.base64 || base64Bytes(photo.base64) > MAX_PHOTO_BYTES)
        throw new Error(
          t("Photo could not be reduced to 1.5 MB. Choose a smaller image."),
        );
      update("data_url", "data:image/jpeg;base64," + photo.base64);
      update("preview_uri", photo.uri);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const launched = useRef(false);
  useEffect(() => {
    if (["equipmentCheck", "attendance"].includes(kind) && !launched.current) {
      launched.current = true;
      void pickPhoto(true);
    }
  }, []);
  async function improve() {
    if (!values.raw_text.trim()) {
      setError(t("Add your site notes first."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      setAnalysis(
        await client.request("/ai/improve", "POST", {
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
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      prepareForm(kind, values);
      if (
        ![
          "project",
          "equipmentLog",
          "equipmentCheck",
          "reject",
          "comment",
        ].includes(kind) &&
        !values.project_id
      )
        throw new Error(t("Choose a project first."));
      if (customOptions.weather && !values.weather.trim())
        throw new Error(t("Specify other"));
      let result: SiteRecord | undefined;
      if (kind === "reject") {
        result = await client.request(`/records/${record!.id}/status`, "POST", {
          status: "rejected",
          version: record!.version,
          reason: values.reason,
        });
      } else if (kind === "attendance") {
        await client.request("/attendance", "POST", {
          worker_id: values.worker_id,
          action: values.action,
          data_url: values.data_url,
        });
      } else if (kind === "equipmentCheck") {
        await client.request(
          `/equipment/${values.equipment_id}/check`,
          "POST",
          {
            action: values.action,
            signature: values.signature,
            reason: values.reason,
            data_url: values.data_url,
          },
        );
      } else if (kind === "equipmentLog") {
        await client.request("/equipment-log", "POST", {
          equipment_id: values.equipment_id,
          date: values.date,
          working_hours: prepareForm(kind, values).working_hours,
          idle_hours: prepareForm(kind, values).idle_hours,
          reason: values.reason,
          signature: values.signature,
        });
      } else {
        const data = prepareForm(kind, values);
        for (const key of [
          "progress",
          "planned",
          "budget",
          "workers",
          "quantity",
        ])
          if (key in data) data[key] = Number(data[key]);
        if (kind === "report" && !data.completed.trim())
          data.completed = data.raw_text;
        if (kind === "photo") data.report_id = data.report_id || null;
        if (kind === "comment") data.request_id = record!.id;
        result = await client.request(
          record &&
            [
              "report",
              "task",
              "request",
              "project",
              "camera",
              "worker",
              "equipment",
            ].includes(kind)
            ? "/records/" + record.id
            : "/records/" + kind,
          record &&
            [
              "report",
              "task",
              "request",
              "project",
              "camera",
              "worker",
              "equipment",
            ].includes(kind)
            ? "PATCH"
            : "POST",
          {
            project_id: kind === "project" ? null : values.project_id,
            data,
            version: record?.version,
          },
        );
      }
      saved.current = true;
      if (kind === "report" && !record)
        await AsyncStorage.removeItem(draftKey).catch(() => {});
      onDirty(false);
      if (result?.account) setCredentials(result.account);
      else onSaved(result);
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
  if (!draftReady) return <Body muted>{t("Opening draft…")}</Body>;
  if (credentials)
    return (
      <Card>
        <Heading>{t("Worker account created")}</Heading>
        <Body muted>{t("Give these credentials to the worker securely. The password is shown only once.")}</Body>
        <Text selectable style={s.body}>{credentials.email}</Text>
        <Text selectable style={s.body}>{credentials.temporary_password}</Text>
        <Button title={t("Done")} onPress={() => onSaved()} />
      </Card>
    );
  return (
    <View style={{ gap: 18 }}>
      <Body muted>
        {t(
          "Required fields must be completed. Optional fields can be skipped.",
        )}
      </Body>
      {restored && (
        <Notice>
          {t("Your last report draft was restored from this phone.")}
        </Notice>
      )}
      {![
        "project",
        "equipmentLog",
        "equipmentCheck",
        "reject",
        "comment",
      ].includes(kind) && (
        <Choices
          label={t("Project")}
          required
          value={values.project_id}
          options={projects.map((p) => ({ value: p.id, label: p.data.name }))}
          onChange={(v) => {
            if (!busy && !record) update("project_id", v);
          }}
        />
      )}
      {!projects.length && kind !== "project" && (
        <Notice>{t("Create a project before adding site records.")}</Notice>
      )}
      {kind === "report" && (
        <>
          {field("raw_text", t("Notes for AI analysis"), {
            multiline: true,
            readonly: !!record,
            placeholder: t("What was completed? How many people worked? What materials and equipment were used?"),
          })}
          {!record && (
            <Button
              secondary
              icon="sparkles-outline"
              title={workspace.ai === "local_rules" ? t("Structure with local rules") : t("Help structure this report")}
              onPress={improve}
              busy={busy}
              disabled={!values.project_id || values.raw_text.trim().length < 5}
            />
          )}
          {analysis && (
            <Card>
              <Heading>{t("Review the suggested draft")}</Heading>
              <Tagline provider={analysis.provider} />
              <Body muted>{t("Summary")}</Body>
              <Body>{analysis.result.summary}</Body>
              <Body>{analysis.result.completed}</Body>
              <Body muted>{t("Workers on site")}: {analysis.result.workers ?? "—"}</Body>
              {analysis.result.risks?.map((risk: string, i: number) => <Body key={i}>• {risk}</Body>)}
              <Button secondary title={t("Use this draft")} disabled={busy} onPress={() => {
                setValues((v) => ({
                  ...v,
                  completed: analysis.result.completed,
                  problems: analysis.result.problems,
                  workers: analysis.result.workers == null ? v.workers : String(analysis.result.workers),
                  zone: analysis.result.work_zone || v.zone,
                  weather: analysis.result.weather || v.weather,
                  equipment: analysis.result.equipment_used || v.equipment,
                  materials: analysis.result.materials || v.materials,
                  journal: analysis.result.journal || v.journal,
                  analysis_id: analysis.id,
                }));
                onDirty(true);
                setAnalysis(null);
              }} />
            </Card>
          )}
          {field("title", t("Report title"), {
            placeholder: t("Electrical work · Block A"),
          })}
          <View style={s.horizontal}>
            <View style={{ flex: 1 }}>
              {field("date", t("Date · YYYY-MM-DD"))}
            </View>
            <View style={{ flex: 1 }}>
              {field("workers", t("Workers on site"), { numeric: true })}
            </View>
          </View>
          {field("zone", t("Work zone"), {
            placeholder: t("Block A, levels 2–3"),
          })}
          {values.analysis_id && (
            <Notice>
              {t(
                "Suggested text applied. Check the details before saving your draft.",
              )}
            </Notice>
          )}
          {field("completed", t("Completed work"), {
            multiline: true,
            placeholder: t("Leave blank to use your original notes."),
          })}
          {field("equipment", t("Equipment used"))}
          {field("materials", t("Materials used"))}
          {field("problems", t("Problems and delays"), { multiline: true })}
          <Card>
            <Heading>{t("Production journal")}</Heading>
            <Body muted>{t("Check the AI suggestions against the site notes before saving.")}</Body>
            {journalField("description", t("Work description and conditions"))}
            {journalField("unit", t("Unit of measure"))}
            {journalField("quantity", t("Completed quantity"), true)}
            {journalField("crew", t("Crew and foreman"))}
            {journalField("materials", t("Materials and quality"))}
            {journalField("supervisor", t("Supervising technical staff"))}
            {journalField("inspection_notes", t("Inspection remarks"))}
          </Card>
          {selector("weather", t("Weather"), weatherStates)}
          {field("signature", t("Your name · acknowledgement"))}
          <Body muted style={{ fontSize: 12 }}>
            {t(
              "Saved as a draft for human review. Original notes are retained. Draft text is saved on this phone; submission needs a connection.",
            )}
          </Body>
        </>
      )}
      {kind === "request" && (
        <>
          {field("title", t("What do you need?"), {
            placeholder: t("Cable trays, 200 × 50 mm"),
          })}
          {choices("category", t("Category"), [
            "material",
            "tool",
            "equipment",
            "fuel",
            "service",
            "other",
          ])}
          {choices("priority", t("Priority"), ["normal", "urgent", "critical"])}
          <View style={s.horizontal}>
            <View style={{ flex: 1 }}>
              {field("quantity", t("Quantity"), { numeric: true })}
            </View>
            <View style={{ flex: 1 }}>{field("unit", t("Unit"))}</View>
          </View>
          {field("deadline", t("Needed by · YYYY-MM-DD"))}
          {field("responsible", t("Procurement manager"))}
          {field("description", t("Details and reason"), { multiline: true })}
        </>
      )}
      {kind === "project" && (
        <>
          {field("name", t("Project name"))}
          {record && (
            <Body muted>
              {t("Code")}: {record.data.code}
            </Body>
          )}
          {field("location", t("Location"))}
          {field("manager", t("Project manager"))}
          {field("end_date", t("Target completion · YYYY-MM-DD"))}
          <View style={s.horizontal}>
            <View style={{ flex: 1 }}>
              {field("progress", t("Completed %"), { numeric: true })}
            </View>
            <View style={{ flex: 1 }}>
              {field("planned", t("Planned %"), { numeric: true })}
            </View>
          </View>
          {field("budget", t("Budget · KZT"), { numeric: true })}
          {field("description", t("Description"), { multiline: true })}
        </>
      )}
      {kind === "worker" && (
        <>
          {field("name", t("Full name"))}
          {selector("trade", t("Trade / role"), occupations)}
          {(workspace.user.role === "director" || !!record?.data.email) &&
            field("email", t("Worker email for sign-in"), {
              required: workspace.user.role === "director" && !record,
              readonly: !!record,
            })}
          {field("phone", t("Phone number"))}
          {(workspace.user.role !== "director" || !!record) && <Choices
            label={t("Linked account")}
            value={values.user_id || ""}
            options={[
              { value: "", label: "—" },
              ...team
                .filter(
                  (u) =>
                    !u.disabled && u.project_ids.includes(values.project_id),
                )
                .map((u) => ({ value: u.id, label: u.name })),
            ]}
            onChange={(v) => update("user_id", v || null)}
          />}
          <Body muted>
            {workspace.user.role === "director" && !record
              ? t("A sign-in account and one-time password will be created when you save.")
              : t("Account assignments can be managed from the desktop workspace.")}
          </Body>
        </>
      )}
      {kind === "task" && (
        <>
          {field("title", t("Task title"))}
          {field("start_date", t("Start date · YYYY-MM-DD"))}
          {field("end_date", t("End date · YYYY-MM-DD"))}
          {field("progress", t("Progress %"), { numeric: true })}
          <Choices
            label={t("Task type")}
            value={values.milestone ? "milestone" : "task"}
            options={[{ value: "task", label: t("Task") }, { value: "milestone", label: t("Milestone") }]}
            onChange={(v) => update("milestone", v === "milestone")}
          />
          {field("description", t("Description"), { multiline: true })}
        </>
      )}
      {kind === "equipment" && (
        <>
          {field("name", t("Equipment name"))}
          {field("type", t("Equipment type"))}
          {field("plate", t("Registration / fleet number"))}
          {field("operator", t("Operator name"))}
          <Choices
            label={t("Operator")}
            value={values.operator_id || ""}
            options={[
              { value: "", label: "—" },
              ...team
                .filter(
                  (u) =>
                    u.role === "operator" &&
                    !u.disabled &&
                    u.project_ids.includes(values.project_id),
                )
                .map((u) => ({ value: u.id, label: u.name })),
            ]}
            onChange={(v) => update("operator_id", v || null)}
          />
        </>
      )}
      {kind === "equipmentLog" && (
        <>
          <Heading>{initial.equipment_name}</Heading>
          {field("date", t("Date · YYYY-MM-DD"))}
          <View style={s.horizontal}>
            <View style={{ flex: 1 }}>
              {field("working_hours", t("Worked hours"), { numeric: true })}
            </View>
            <View style={{ flex: 1 }}>
              {field("idle_hours", t("Idle hours"), { numeric: true })}
            </View>
          </View>
          {choices("reason", t("Downtime reason"), [
            "No material",
            "No work front",
            "Equipment failure",
            "Weather delay",
            "No operator",
            "Management delay",
          ])}
          {field("reason", t("Reason / details"))}
          {field("signature", t("Operator name · acknowledgement"))}
          <Body muted>
            {t(
              "Total hours must not exceed 24. One log per equipment item per day.",
            )}
          </Body>
        </>
      )}
      {["equipmentCheck", "attendance"].includes(kind) && (
        <>
          <Heading>{label(values.action)}</Heading>
          <Notice>{t("A photo is required for this action.")}</Notice>
          <Button
            secondary
            icon="camera-outline"
            title={t("Camera")}
            onPress={() => pickPhoto(true)}
            disabled={busy}
          />
          {values.preview_uri && (
            <PhotoButton
              client={client}
              photos={[
                { uri: values.preview_uri, caption: t("Photo evidence") },
              ]}
            />
          )}
          {values.action === "pause" && field("reason", t("Downtime reason"))}
        </>
      )}
      {kind === "equipmentCheck" && (
        <>
          <Heading>{initial.equipment_name}</Heading>
          <Body>
            {values.action === "check_in"
              ? t("Confirm this equipment has arrived on site.")
              : values.action === "check_out"
                ? t("Confirm this equipment has left the site.")
                : label(values.action)}
          </Body>
          {field("signature", t("Your name · acknowledgement"))}
          <Body muted>{t("The server records the check-in/out time.")}</Body>
        </>
      )}
      {kind === "photo" && (
        <>
          <View style={s.horizontal}>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                icon="camera-outline"
                title={t("Camera")}
                onPress={() => pickPhoto(true)}
                disabled={busy}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                icon="images-outline"
                title={t("Library")}
                onPress={() => pickPhoto(false)}
                disabled={busy}
              />
            </View>
          </View>
          {values.preview_uri && (
            <PhotoButton
              client={client}
              photos={[
                { uri: values.preview_uri, caption: t("Selected site photo") },
              ]}
            />
          )}
          {field("caption", t("Photo caption"))}
          {choices("stage", t("Work stage"), ["before", "during", "after"])}
          <Choices
            label={t("Attach to a daily report (optional)")}
            value={values.report_id}
            options={[
              { value: "", label: t("No report") },
              ...workspace.records
                .filter(
                  (r) =>
                    r.kind === "report" && r.project_id === values.project_id,
                )
                .map((r) => ({ value: r.id, label: r.data.title })),
            ]}
            onChange={(v) => {
              if (!busy) update("report_id", v);
            }}
          />
          <Body muted>
            {t(
              "Photos are compressed to at most 1.5 MB. The original stays in your photo library.",
            )}
          </Body>
        </>
      )}
      {kind === "camera" && (
        <>
          {field("name", t("Camera name"))}
          {field("zone", t("Site zone"))}
          {field("provider", t("Provider / NVR"))}
          {field("url", t("Camera web address"), { placeholder: "https://…" })}
          {field("description", t("Notes"), { multiline: true })}
        </>
      )}
      {kind === "comment" && field("body", t("Comment"), { multiline: true })}
      {kind === "reject" && (
        <>
          {field("reason", t("What needs to be corrected?"), {
            multiline: true,
          })}
          <Body muted>{t("The reason is saved in the record history.")}</Body>
        </>
      )}
      {!!error && <Notice error>{error}</Notice>}
      <Button
        title={
          kind === "report"
            ? t("Save report draft")
            : kind === "reject"
              ? t("Reject with reason")
              : kind === "equipmentCheck"
                ? label(values.action)
                : kind === "photo"
                  ? t("Upload photo")
                  : record && !["comment", "equipmentLog"].includes(kind)
                    ? t("Save changes")
                    : kind === "request"
                      ? t("Create request")
                      : t("Save")
        }
        icon="checkmark-outline"
        busy={busy}
        disabled={
          ["photo", "equipmentCheck", "attendance"].includes(kind) &&
          !values.data_url
        }
        onPress={save}
      />
    </View>
  );
}
function Tagline({ provider }: { provider: string }) {
  return (
    <Body muted style={{ fontSize: 12 }}>
      {provider === "local_rules"
        ? t("Local rules · no language model")
        : provider === "deepseek"
          ? `DeepSeek · ${t("AI suggestion · confirm all facts")}`
          : t("AI suggestion · confirm all facts")}
    </Body>
  );
}
