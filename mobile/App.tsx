import {
  t,
  getLanguage,
  getLocale,
  useLanguage,
  setLanguage,
  languages,
} from "./src/i18n";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  ApiError,
  Client,
  clearConnection,
  defaultEndpoint,
  loadConnection,
  normalizeEndpoint,
  saveConnection,
  type Connection,
} from "./src/api";
import { Form, type Composer } from "./src/forms";
import {
  Activity,
  Cameras,
  Detail,
  Equipment,
  Home,
  More,
  Photos,
  Projects,
  Records,
  Workers,
  Team,
  type PageName,
  type ScreenProps,
} from "./src/screens";
import { type Workspace, label, pageAllowed, type Role } from "./src/types";
import {
  Body,
  Button,
  Card,
  Choices,
  Field,
  Heading,
  Icon,
  IconButton,
  Notice,
  Page,
  Tag,
  colors,
  s,
  type IconName,
} from "./src/ui";

export default function App() {
  const { ready } = useLanguage();
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {ready ? (
        <Root />
      ) : (
        <ActivityIndicator color={colors.accent} style={{ flex: 1 }} />
      )}
    </SafeAreaProvider>
  );
}
function Root() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [starting, setStarting] = useState(true),
    [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false),
    [busy, setBusy] = useState(false);
  const [page, setPage] = useState<PageName>("home"),
    [project, setProject] = useState("");
  const pageHistory = useRef<PageName[]>([]);
  const [detail, setDetail] = useState<string | null>(null),
    [composer, setComposer] = useState<Composer | null>(null);
  const [projectPicker, setProjectPicker] = useState(false),
    [modalBusy, setModalBusy] = useState(false);
  const dirty = useRef(false),
    active = useRef<Connection | null>(null),
    inFlight = useRef(false);
  const client = connection
    ? new Client(connection.endpoint, connection.token)
    : null;
  const navigate = (next: PageName) => {
    if (workspace?.user.must_change_password && next !== "settings") return;
    setPage((current) => {
      if (current !== next) pageHistory.current.push(current);
      return next;
    });
  };
  const resetView = () => {
    setWorkspace(null);
    setPage("home");
    pageHistory.current = [];
    setProject("");
    setDetail(null);
    setComposer(null);
    setProjectPicker(false);
    dirty.current = false;
  };
  const refresh = useCallback(async (conn: Connection) => {
    const data = await new Client(conn.endpoint, conn.token).request<Workspace>(
      "/bootstrap",
    );
    if (active.current !== conn) return;
    setWorkspace(data);
    if (data.user.must_change_password) setPage("settings");
    else setPage((current) => pageAllowed(data.user.role, current)
      ? current
      : data.user.role === "worker" ? "workers"
      : data.user.role === "operator" ? "equipment"
      : data.user.role === "procurement" ? "requests"
      : data.user.role === "it" ? "activity" : "home");
    setError("");
    setProject((p) =>
      data.records.some((r) => r.kind === "project" && r.id === p) ? p : "",
    );
  }, []);
  useEffect(() => {
    loadConnection()
      .then(async (saved) => {
        // Follow the configured server after a build update or a development URL change.
        // A token saved for another server must never be sent to the new address.
        if (saved && defaultEndpoint) {
          let current = "";
          try {
            current = normalizeEndpoint(defaultEndpoint);
          } catch {}
          if (current && current !== saved.endpoint) {
            await clearConnection();
            setError(
              t("The app connection was updated. Please sign in again."),
            );
            return;
          }
        }
        if (saved) {
          active.current = saved;
          setConnection(saved);
          try {
            await refresh(saved);
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) {
              await clearConnection();
              active.current = null;
              setConnection(null);
              setError(t("Your session expired. Please sign in again."));
            } else setError((e as Error).message);
          }
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setStarting(false));
  }, []);
  async function reload() {
    if (!connection || inFlight.current) return;
    setRefreshing(true);
    try {
      await refresh(connection);
    } catch (e) {
      handleError(e);
    } finally {
      setRefreshing(false);
    }
  }
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && active.current)
        refresh(active.current).catch((e) => setError(e.message));
    });
    return () => subscription.remove();
  }, [refresh]);
  function closeOverlay() {
    if (modalBusy || busy) return;
    const close = () => {
      if (composer) {
        setComposer(null);
        dirty.current = false;
      } else if (detail) setDetail(null);
      else setProjectPicker(false);
    };
    if (composer && dirty.current)
      Alert.alert(
        t("Close this form?"),
        composer.kind === "report" && !composer.record
          ? t("Your report text is saved as a draft on this phone.")
          : t("Unsaved changes will be lost."),
        [
          { text: t("Keep editing"), style: "cancel" },
          { text: t("Close form"), onPress: close },
        ],
      );
    else close();
  }
  function goBack() {
    if (composer || detail || projectPicker) {
      closeOverlay();
      return true;
    }
    if (workspace?.user.must_change_password) return true;
    let previous = pageHistory.current.pop();
    while (previous && !pageAllowed(workspace?.user.role || "worker", previous))
      previous = pageHistory.current.pop();
    if (previous) {
      setPage(previous);
      return true;
    }
    const role = workspace?.user.role;
    const landing: PageName = role === "worker" ? "workers"
      : role === "operator" ? "equipment"
      : role === "procurement" ? "requests"
      : role === "it" ? "activity" : "home";
    if (page !== landing) {
      setPage(landing);
      return true;
    }
    return false;
  }
  const edgeSwipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      Platform.OS === "ios" &&
      gesture.x0 < 32 &&
      gesture.dx > 28 &&
      Math.abs(gesture.dy) < 25,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx > 90 && Math.abs(gesture.dy) < 80) goBack();
    },
  });
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      goBack,
    );
    return () => subscription.remove();
  }, [composer, detail, projectPicker, page, modalBusy, busy]);
  function handleError(e: unknown) {
    const message = (e as Error).message;
    setError(message);
    if (e instanceof ApiError && e.status === 401)
      Alert.alert(
        t("Session expired"),
        t(
          "Sign in again to continue. Your report draft remains on this phone.",
        ),
        [
          {
            text: t("Sign in"),
            onPress: () => {
              clearConnection().catch(() => {});
              active.current = null;
              setConnection(null);
              resetView();
            },
          },
        ],
      );
    else Alert.alert(t("Could not complete action"), message);
  }
  async function run(action: () => Promise<unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
      if (connection) await refresh(connection);
    } catch (e) {
      handleError(e);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function signedIn(conn: Connection) {
    await saveConnection(conn);
    active.current = conn;
    setConnection(conn);
    resetView();
    try {
      await refresh(conn);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      if (client) await client.request("/auth/logout", "POST", {});
    } catch {
      Alert.alert(
        t("Signed out on this phone"),
        t(
          "The server could not be reached to revoke the session. It expires automatically within 24 hours.",
        ),
      );
    }
    try {
      await clearConnection();
      active.current = null;
      setConnection(null);
      resetView();
      setError("");
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }
  if (starting)
    return (
      <SafeAreaView
        style={[
          s.root,
          { alignItems: "center", justifyContent: "center", gap: 20 },
        ]}
      >
        <Image
          source={require("./assets/icon.png")}
          style={{ width: 64, height: 64, borderRadius: 15 }}
        />
        <ActivityIndicator color={colors.accent} />
        <Body muted>{t("Opening your workspace…")}</Body>
      </SafeAreaView>
    );
  if (!connection) return <Login onSignedIn={signedIn} message={error} />;
  if (!workspace || !client)
    return (
      <SafeAreaView style={s.root}>
        <Page>
          <Heading large>{t("Let’s reconnect")}</Heading>
          <Notice error>{error || t("Loading your workspace…")}</Notice>
          <Button title={t("Try again")} onPress={reload} busy={refreshing} />
          <Button
            secondary
            title={t("Sign out")}
            onPress={logout}
            busy={busy}
          />
        </Page>
      </SafeAreaView>
    );
  const projects = workspace.records.filter((r) => r.kind === "project");
  const selected = projects.find((r) => r.id === project);
  const currentRecord = workspace.records.find((r) => r.id === detail);
  const compose = (value: Composer) => {
    dirty.current = false;
    setComposer(value);
  };
  const props: ScreenProps = {
    workspace,
    client,
    project,
    busy,
    navigate,
    detail: (r) => setDetail(r.id),
    compose,
    run,
  };
  const corePages = ["home", "projects", "reports", "requests", "more"];
  const pageContent = () => {
    switch (
      pageAllowed(workspace.user.role, page)
        ? page
        : workspace.user.role === "procurement"
          ? "requests"
          : workspace.user.role === "operator"
            ? "equipment"
            : workspace.user.role === "worker"
              ? "workers"
            : "activity"
    ) {
      case "home":
        return <Home {...props} />;
      case "projects":
        return <Projects {...props} />;
      case "reports":
        return <Records key="reports" {...props} kind="report" />;
      case "requests":
        return <Records key="requests" {...props} kind="request" />;
      case "more":
        return <More {...props} />;
      case "workers":
        return <Workers {...props} />;
      case "equipment":
        return <Equipment {...props} />;
      case "photos":
        return <Photos {...props} />;
      case "cameras":
        return <Cameras {...props} />;
      case "activity":
        return <Activity {...props} />;
      case "settings":
        return (
          <>
            <Heading large>{t("Settings")}</Heading>
            <Team {...props} />
            <PasswordSettings
              client={client}
              required={!!workspace.user.must_change_password}
              onChanged={() => refresh(connection)}
            />
            <Card>
              <Heading>{t("App language")}</Heading>
              <Choices
                label={t("Language")}
                value={getLanguage()}
                options={languages}
                onChange={(value) => {
                  void setLanguage(value as "ru" | "kk").catch(() =>
                    Alert.alert(
                      t("Could not complete action"),
                      t("Could not save language. Please try again."),
                    ),
                  );
                }}
              />
              <Body muted>{t("Language saved on this device.")}</Body>
            </Card>
            <Card>
              <Heading>{t("Region and formats")}</Heading>
              <Body>{t("Kazakhstan")}</Body>
              <Body muted>{t("KZT · Kazakhstan time (UTC+5)")}</Body>
            </Card>
            <Card>
              <Heading>{workspace.user.name}</Heading>
              <Body muted>{workspace.user.email}</Body>
              <Tag value={workspace.user.role} />
              <Body>{workspace.company.name}</Body>
            </Card>
            <Button
              secondary
              title={t("Sign out")}
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  t("Sign out?"),
                  t(
                    "Your saved report draft will stay on this phone for your next sign-in.",
                  ),
                  [
                    { text: t("Cancel"), style: "cancel" },
                    { text: t("Sign out"), onPress: logout },
                  ],
                )
              }
            />
          </>
        );
    }
  };
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={s.root} {...edgeSwipe.panHandlers}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 9,
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          backgroundColor: colors.white,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}
      >
        {!corePages.includes(page) ? (
          <IconButton
            icon="arrow-back"
            label={t("Back to workspace")}
            onPress={() => navigate("more")}
          />
        ) : (
          <Image
            source={require("./assets/icon.png")}
            style={{ width: 32, height: 32, borderRadius: 9, marginRight: 6 }}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Choose project")}
          onPress={() => setProjectPicker(true)}
          style={{ flex: 1, minHeight: 44, justifyContent: "center", gap: 3 }}
        >
          <Body
            muted
            numberOfLines={1}
            style={{ fontSize: 10, lineHeight: 14, letterSpacing: 0.6 }}
          >
            {workspace.company.name.toUpperCase()}
          </Body>
          <View style={s.horizontal}>
            <Body
              numberOfLines={1}
              style={{ fontSize: 13, fontWeight: "600", flexShrink: 1 }}
            >
              {selected?.data.name || t("All projects")}
            </Body>
            <Icon name="chevron-down" size={14} />
          </View>
        </Pressable>
        <IconButton
          label={t("Your account")}
          icon="person-circle-outline"
          onPress={() => navigate("settings")}
        />
      </View>
      {busy && (
        <ActivityIndicator
          color={colors.accent}
          style={{ position: "absolute", right: 16, top: 75, zIndex: 5 }}
        />
      )}
      <Page key={page} refreshing={refreshing} onRefresh={reload}>
        {!!error && <Notice error>{error}</Notice>}
        {pageContent()}
      </Page>
      {!workspace.user.must_change_password && <BottomTabs role={workspace.user.role} page={page} onChange={navigate} />}
      <Modal
        visible={!!composer || !!detail || projectPicker}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeOverlay}
      >
        <SafeAreaView style={s.root} {...edgeSwipe.panHandlers}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View
              style={[
                s.spread,
                {
                  paddingHorizontal: 15,
                  paddingVertical: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                  backgroundColor: colors.white,
                },
              ]}
            >
              <Body style={{ fontWeight: "600" }}>
                {composer
                  ? t(
                      composer.record &&
                        ["report", "request", "project", "camera"].includes(
                          composer.kind,
                        )
                        ? "Edit record"
                        : "New record",
                    )
                  : projectPicker
                    ? t("Choose a project")
                    : t("Details")}
              </Body>
              <IconButton
                icon="close"
                label={t("Close")}
                onPress={closeOverlay}
              />
            </View>
            <Page>
              {composer ? (
                <Form
                  key={`${composer.kind}:${composer.record?.id || "new"}`}
                  composer={composer}
                  workspace={workspace}
                  project={project}
                  client={client}
                  onDirty={(v) => {
                    dirty.current = v;
                  }}
                  onBusy={setModalBusy}
                  onSaved={(record) => {
                    setComposer(null);
                    dirty.current = false;
                    if (record) {
                      setWorkspace((w) =>
                        w
                          ? {
                              ...w,
                              records: [
                                ...w.records.filter((r) => r.id !== record.id),
                                record,
                              ],
                            }
                          : w,
                      );
                      if (
                        ["project", "report", "request", "equipment"].includes(
                          record.kind,
                        )
                      )
                        setDetail(record.id);
                    }
                    refresh(connection).catch((e) =>
                      setError(
                        t(
                          "Saved, but the latest list could not be loaded. Pull down to refresh.",
                        ) + e.message,
                      ),
                    );
                  }}
                />
              ) : projectPicker ? (
                <Choices
                  label={t("Project scope")}
                  value={project}
                  options={[
                    { value: "", label: t("All projects") },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.data.name,
                    })),
                  ]}
                  onChange={(v) => {
                    setProject(v);
                    setProjectPicker(false);
                  }}
                />
              ) : currentRecord ? (
                <Detail {...props} record={currentRecord} />
              ) : (
                <Body muted>{t("This record is no longer available.")}</Body>
              )}
            </Page>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
function PasswordSettings({ client, required, onChanged }: {
  client: Client;
  required: boolean;
  onChanged: () => Promise<void>;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return <Card>
    <Heading>{required ? t("Change your temporary password") : t("Change password")}</Heading>
    {required && <Notice>{t("Change your temporary password to use the app.")}</Notice>}
    <Field required label={t("Current password")} value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" />
    <Field required label={t("New password · at least 12 characters")} value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" />
    {!!message && <Notice>{message}</Notice>}
    <Button title={t("Save password")} disabled={pending || !current || next.length < 12} busy={pending} onPress={async () => {
      setPending(true);
      setMessage("");
      try {
        await client.request("/auth/change-password", "POST", { current_password: current, new_password: next });
        setCurrent(""); setNext("");
        await onChanged();
        setMessage(t("Password changed."));
      } catch (error) { setMessage((error as Error).message); }
      finally { setPending(false); }
    }} />
  </Card>;
}

function BottomTabs({
  role,
  page,
  onChange,
}: {
  role: Role;
  page: PageName;
  onChange: (p: PageName) => void;
}) {
  const insets = useSafeAreaInsets();
  const tabs: [PageName, IconName, string][] = [
    ["home", "grid-outline", t("Today")],
    ["projects", "business-outline", t("Projects")],
    ["reports", "document-text-outline", t("Reports")],
    ["requests", "cube-outline", t("Requests")],
    ["equipment", "construct-outline", t("Equipment")],
    ["workers", "people-outline", t("Workers")],
    ["activity", "time-outline", t("Activity")],
    ["more", "menu-outline", t("More")],
  ];
  return (
    <View
      style={{
        flexDirection: "row",
        paddingTop: 7,
        paddingBottom: Math.max(insets.bottom, 10),
        backgroundColor: colors.white,
        borderTopWidth: 1,
        borderTopColor: colors.line,
      }}
    >
      {tabs
        .filter(
          ([id]) =>
            pageAllowed(role, id) &&
            (id !== "equipment" || role === "operator") &&
            (id !== "workers" || role === "worker") &&
            (id !== "activity" || role === "it"),
        )
        .map(([id, icon, title]) => {
          const selected =
            page === id || (id === "more" && !tabs.some((t) => t[0] === page));
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={title}
              onPress={() => onChange(id)}
              style={{
                flex: 1,
                minHeight: 53,
                gap: 5,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 3,
                  borderRadius: 10,
                  backgroundColor: selected ? colors.soft : "transparent",
                }}
              >
                <Icon
                  name={icon}
                  size={22}
                  color={selected ? colors.accent : colors.muted}
                />
              </View>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: selected ? "700" : "500",
                  color: selected ? colors.accent : colors.muted,
                }}
              >
                {title}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );
}
function Login({
  onSignedIn,
  message,
}: {
  onSignedIn: (c: Connection) => Promise<void>;
  message: string;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [name, setName] = useState(""),
    [company, setCompany] = useState(""),
    [register, setRegister] = useState(false);
  const [error, setError] = useState(message),
    [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (!defaultEndpoint)
        throw new Error(
          t(
            "This app version cannot connect. Please contact your administrator.",
          ),
        );
      const address = normalizeEndpoint(defaultEndpoint);
      const data = await new Client(address).request(
        register ? "/auth/register" : "/auth/login",
        "POST",
        register
          ? { name, company, email: email.trim(), password }
          : { email: email.trim(), password },
      );
      if (!data.session_token)
        throw new Error(
          t("Sign-in is temporarily unavailable. Please try again later."),
        );
      await onSignedIn({ endpoint: address, token: data.session_token });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          contentContainerStyle={[
            s.page,
            { flexGrow: 1, paddingTop: 38, paddingBottom: 48, gap: 24 },
          ]}
        >
          <View style={s.horizontal}>
            <Image
              source={require("./assets/icon.png")}
              style={{ width: 42, height: 42, borderRadius: 11 }}
            />
            <Heading>siteflow</Heading>
          </View>
          <View style={{ gap: 10, marginTop: 20 }}>
            <Heading large>
              {register
                ? t("Your team. Your workspace.")
                : t("Sign in to Siteflow")}
            </Heading>
            <Body muted>
              {register
                ? t("Create your company’s construction workspace.")
                : t(
                    "Your sites, your team, and the work ahead. All in one place.",
                  )}
            </Body>
          </View>
          <View style={{ gap: 17 }}>
            {register && (
              <>
                <Field
                  required
                  label={t("Your name")}
                  value={name}
                  onChangeText={setName}
                  editable={!busy}
                  autoComplete="name"
                />
                <Field
                  required
                  label={t("Company name")}
                  value={company}
                  onChangeText={setCompany}
                  editable={!busy}
                />
              </>
            )}
            <Field
              required
              label={t("Email")}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!busy}
            />
            <Field
              required
              label={
                register
                  ? t("Password · at least 12 characters")
                  : t("Password")
              }
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={register ? "new-password" : "current-password"}
              editable={!busy}
            />
            {!!error && <Notice error>{error}</Notice>}
            <Button
              title={register ? t("Create workspace") : t("Sign in")}
              busy={busy}
              onPress={() => submit()}
            />
            <Button
              secondary
              title={
                register
                  ? t("Already have an account? Sign in")
                  : t("Create your company workspace")
              }
              disabled={busy}
              onPress={() => {
                setRegister(!register);
                setError("");
              }}
            />
          </View>
          <Body muted style={{ fontSize: 12 }}>
            {t("Use the account provided by your company administrator.")}
          </Body>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
