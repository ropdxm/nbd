import { setLanguage, LANGUAGE_KEY } from "../src/i18n";
import { translate } from "../../shared/messages";
const ru = (key: string) => translate("ru", key);
const kk = (key: string) => translate("kk", key);
import React from "react";
import { jest, beforeEach, test, expect } from "@jest/globals";
import { Alert } from "react-native";
import {
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "../App";
import { Form } from "../src/forms";
import * as ImagePicker from "expo-image-picker";
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true })),
  launchImageLibraryAsync: jest.fn(),
}));
import { loadConnection, clearConnection } from "../src/api";
import type { Workspace } from "../src/types";

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(30000);

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@expo/vector-icons/Ionicons", () => "Icon");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
const mockRequest =
  jest.fn<(path: string, method?: string, body?: any) => Promise<any>>();
jest.mock("../src/api", () => ({
  ApiError: class extends Error {},
  defaultEndpoint: "http://test-server:4175",
  normalizeEndpoint: (value: string) => value,
  loadConnection: jest.fn(async () => null),
  saveConnection: jest.fn(async () => {}),
  clearConnection: jest.fn(async () => {}),
  Client: class {
    endpoint = "http://test-server:4175";
    request(path: string, method?: string, body?: any) {
      return mockRequest(path, method, body);
    }
    imageSource(uri: string) {
      return { uri };
    }
    async loadPhoto(uri: string) {
      return { uri: "file:///cached-photo.jpg", dispose: jest.fn() };
    }
    shareExport = jest.fn();
  },
}));

let workspace: Workspace;
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await setLanguage("ru");
  jest.mocked(loadConnection).mockResolvedValue(null);
  workspace = {
    user: {
      id: "foreman",
      name: "Alex Foreman",
      company_id: "company",
      email: "alex@example.test",
      role: "foreman",
      project_ids: ["p1"],
    },
    company: { id: "company", name: "Construction Team", color: "#bd4929" },
    records: [
      {
        id: "p1",
        kind: "project",
        company_id: "company",
        project_id: null,
        created_by: "admin",
        created_at: "2026-09-23T08:00:00Z",
        updated_at: "2026-09-23T08:00:00Z",
        version: 1,
        status: "on_track",
        data: {
          name: "Riverside",
          code: "RVR",
          location: "Almaty",
          progress: 30,
          planned: 30,
          end_date: "2026-12-31",
        },
      },
    ],
    activity: [],
    ai: "local_rules",
    demo: true,
  };
  mockRequest.mockImplementation(
    async (path: string, method = "GET", body?: any) => {
      if (path === "/config") return { demo: true };
      if (path === "/auth/login")
        return { ...workspace.user, session_token: "test-token" };
      if (path === "/bootstrap") return structuredClone(workspace);
      if (path === "/ai/improve")
        return {
          id: "analysis-1",
          provider: "local_rules",
          result: {
            completed: "Cable trays installed in Block A.",
            problems: "Cable shortage.",
            risks: ["Check material availability."],
            missing_fields: [],
            summary: "Electrical work continued.",
            suggested_request: "Cable",
          },
        };
      if (path === "/records/report") {
        const record = {
          id: "report-1",
          kind: "report",
          company_id: "company",
          project_id: body.project_id,
          created_by: workspace.user.id,
          created_at: "2026-09-23T08:00:00Z",
          updated_at: "2026-09-23T08:00:00Z",
          status: "draft",
          version: 1,
          data: body.data,
        };
        workspace.records.push(record);
        return structuredClone(record);
      }
      if (path === "/records/report-1/status") {
        const record = workspace.records.find((r) => r.id === "report-1")!;
        record.status = body.status;
        record.version++;
        return structuredClone(record);
      }
      throw new Error(`Unexpected native request ${method} ${path}`);
    },
  );
});

test("native sign-in, report assistance, human review and foreman submission", async () => {
  render(<App />);
  await screen.findByLabelText(ru("Email"));
  expect(screen.queryByLabelText(ru("Server address"))).toBeNull();
  expect(screen.queryByText(ru("Open demo workspace"))).toBeNull();
  expect(screen.queryByText("http://test-server:4175")).toBeNull();
  fireEvent.changeText(screen.getByLabelText(ru("Email")), "alex@example.test");
  fireEvent.changeText(screen.getByLabelText(ru("Password")), "TestPassword!");
  fireEvent.press(screen.getByRole("button", { name: ru("Sign in") }));
  await screen.findByText(ru("Today on site"));
  fireEvent.press(
    screen.getByRole("button", { name: ru("Write today's report") }),
  );
  await screen.findByLabelText(ru("Report title"));
  fireEvent.changeText(
    screen.getByLabelText(ru("Report title")),
    "Block A daily report",
  );
  fireEvent.changeText(screen.getByLabelText(ru("Work zone")), "Block A");
  fireEvent.changeText(
    screen.getByLabelText(ru("Notes for AI analysis")),
    "Installed trays, not enough cable.",
  );
  fireEvent.press(
    screen.getByRole("button", { name: ru("Structure with local rules") }),
  );
  await screen.findByText(ru("Review the suggested draft"));
  expect(screen.getByText("Electrical work continued.")).toBeTruthy();
  expect(
    mockRequest.mock.calls.some((call) => call[0] === "/records/report"),
  ).toBe(false);
  fireEvent.press(screen.getByRole("button", { name: ru("Use this draft") }));
  expect(screen.getByLabelText(ru("Completed work")).props.value).toBe(
    "Cable trays installed in Block A.",
  );
  fireEvent.press(
    screen.getByRole("button", { name: ru("Save report draft") }),
  );
  await screen.findByRole("button", { name: ru("Submit for review") });
  expect(mockRequest).toHaveBeenCalledWith(
    "/records/report",
    "POST",
    expect.objectContaining({
      project_id: "p1",
      data: expect.objectContaining({
        raw_text: "Installed trays, not enough cable.",
        analysis_id: "analysis-1",
      }),
    }),
  );
  expect(screen.queryByRole("button", { name: ru("Approve") })).toBeNull();
  const confirmation = jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === ru("Confirm"))?.onPress?.();
    });
  fireEvent.press(
    screen.getByRole("button", { name: ru("Submit for review") }),
  );
  await waitFor(() =>
    expect(mockRequest).toHaveBeenCalledWith(
      "/records/report-1/status",
      "POST",
      { status: "submitted", version: 1 },
    ),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: ru("Submit for review") }),
    ).toBeNull(),
  );
  expect(screen.queryByRole("button", { name: ru("Approve") })).toBeNull();
  confirmation.mockRestore();
});

test("report text survives closing and reopening the native composer without submitting", async () => {
  jest.mocked(loadConnection).mockResolvedValue({
    endpoint: "http://test-server:4175",
    token: "test-token",
  });
  render(<App />);
  await screen.findByText(ru("Today on site"));
  fireEvent.press(
    screen.getByRole("button", { name: ru("Write today's report") }),
  );
  await screen.findByLabelText(ru("Report title"));
  fireEvent.changeText(
    screen.getByLabelText(ru("Report title")),
    "Unfinished site report",
  );
  fireEvent.changeText(
    screen.getByLabelText(ru("Notes for AI analysis")),
    "Twelve workers on site.",
  );
  await waitFor(() =>
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      expect.stringContaining("foreman:p1"),
      expect.stringContaining("Twelve workers on site."),
    ),
  );
  const confirmation = jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === ru("Close form"))?.onPress?.();
    });
  fireEvent.press(screen.getByRole("button", { name: ru("Close") }));
  fireEvent.press(
    screen.getByRole("button", { name: ru("Write today's report") }),
  );
  await screen.findByText(
    ru("Your last report draft was restored from this phone."),
  );
  expect(screen.getByLabelText(ru("Notes for AI analysis")).props.value).toBe(
    "Twelve workers on site.",
  );
  expect(
    mockRequest.mock.calls.some((call) => call[0] === "/records/report"),
  ).toBe(false);
  confirmation.mockRestore();
});

test("foreman can switch Russian to Kazakh in settings and keep it after remount", async () => {
  jest.mocked(loadConnection).mockResolvedValue({
    endpoint: "http://test-server:4175",
    token: "test-token",
  });
  const app = render(<App />);
  await screen.findByText(ru("Today on site"));
  fireEvent.press(screen.getByRole("button", { name: ru("Your account") }));
  await screen.findByText(ru("App language"));
  expect(screen.queryByText("http://test-server:4175")).toBeNull();
  expect(
    screen.getByRole("radio", { name: "Русский" }).props.accessibilityState
      .checked,
  ).toBe(true);
  fireEvent.press(screen.getByRole("radio", { name: "Қазақша" }));
  await screen.findByText(kk("App language"));
  expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe("kk");
  expect(
    screen.getByRole("radio", { name: "Қазақша" }).props.accessibilityState
      .checked,
  ).toBe(true);
  app.unmount();
  render(<App />);
  await screen.findByText(kk("Today on site"));
  expect(screen.getAllByText("Riverside").length).toBeGreaterThan(0);
  fireEvent.press(screen.getByRole("button", { name: kk("Your account") }));
  await screen.findByText(kk("App language"));
  fireEvent.press(screen.getByRole("radio", { name: "Русский" }));
  await screen.findByText(ru("App language"));
});

test("an app endpoint update clears the old session before making requests", async () => {
  jest.mocked(loadConnection).mockResolvedValue({
    endpoint: "https://old.example.test",
    token: "old-token",
  });
  render(<App />);
  await screen.findByLabelText(ru("Email"));
  expect(clearConnection).toHaveBeenCalled();
  expect(mockRequest).not.toHaveBeenCalled();
});

test("equipment arrival opens the camera immediately and cancellation cannot submit evidence", async () => {
  const request = jest.fn<() => Promise<any>>();
  render(
    <Form
      composer={{
        kind: "equipmentCheck",
        initial: { equipment_id: "e0", project_id: "p1", action: "check_in" },
      }}
      workspace={workspace}
      project="p1"
      client={{ endpoint: "http://test-server:4175", request } as any}
      onSaved={jest.fn()}
      onDirty={jest.fn()}
      onBusy={jest.fn()}
    />,
  );
  await waitFor(() =>
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalledTimes(1),
  );
  const submit = screen.getByRole("button", { name: ru("Check in") });
  expect(submit.props.accessibilityState.disabled).toBe(true);
  fireEvent.press(submit);
  expect(request).not.toHaveBeenCalled();
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
});

test("worker form selects occupation, rejects malformed phone, and normalizes a valid phone", async () => {
  const request = jest.fn<
    (path: string, method?: string, body?: any) => Promise<any>
  >(async () => ({}));
  render(
    <Form
      composer={{ kind: "worker" }}
      workspace={workspace}
      project="p1"
      client={{ endpoint: "http://test-server", request } as any}
      onSaved={jest.fn()}
      onDirty={jest.fn()}
      onBusy={jest.fn()}
    />,
  );
  fireEvent.changeText(screen.getByLabelText(ru("Full name")), "Worker");
  fireEvent.press(screen.getByRole("radio", { name: ru("Welder") }));
  fireEvent.changeText(screen.getByLabelText(ru("Phone number")), "123");
  fireEvent.press(screen.getByRole("button", { name: ru("Save") }));
  await screen.findByText(new RegExp("77012345678"));
  expect(request).not.toHaveBeenCalled();
  fireEvent.changeText(
    screen.getByLabelText(ru("Phone number")),
    "+7 (701) 234-56-78",
  );
  fireEvent.press(screen.getByRole("button", { name: ru("Save") }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/records/worker",
      "POST",
      expect.objectContaining({
        data: expect.objectContaining({
          trade: ru("Welder"),
          phone: "+77012345678",
        }),
      }),
    ),
  );
});

test("report weather supports a preset and a custom alternative", async () => {
  render(
    <Form
      composer={{ kind: "report" }}
      workspace={workspace}
      project="p1"
      client={{ endpoint: "http://test-server", request: mockRequest } as any}
      onSaved={jest.fn()}
      onDirty={jest.fn()}
      onBusy={jest.fn()}
    />,
  );
  await screen.findByLabelText(ru("Report title"));
  fireEvent.press(screen.getByRole("radio", { name: ru("Rain") }));
  expect(
    screen.getByRole("radio", { name: ru("Rain") }).props.accessibilityState
      .checked,
  ).toBe(true);
  fireEvent.press(screen.getByRole("radio", { name: ru("Other") }));
  expect(
    screen.getByLabelText(ru("Specify other")).props.accessibilityHint,
  ).toBe(ru("Required"));
  fireEvent.changeText(
    screen.getByLabelText(ru("Specify other")),
    "Rain and hail",
  );
  expect(screen.getByLabelText(ru("Specify other")).props.value).toBe(
    "Rain and hail",
  );
  fireEvent.press(screen.getByRole("radio", { name: ru("Clear sky") }));
  expect(screen.queryByLabelText(ru("Specify other"))).toBeNull();
});

test("worker evidence stays compact and opens both attendance photos", async () => {
  const { Workers } = require("../src/screens");
  const loadPhoto = jest.fn(async (uri: string) => ({
    uri: "file:///cached-photo.jpg",
    dispose: jest.fn(),
  }));
  workspace.records.push(
    {
      ...workspace.records[0],
      id: "worker-photo",
      kind: "worker",
      project_id: "p1",
      data: { name: "Worker", trade: "Welder" },
    },
    {
      ...workspace.records[0],
      id: "attendance-photo",
      kind: "attendance",
      project_id: "p1",
      status: "off_site",
      data: {
        worker_id: "worker-photo",
        check_in: "2026-10-01T08:00:00Z",
        check_out: "2026-10-01T17:00:00Z",
        check_in_evidence: { mime: "image/jpeg" },
        check_out_evidence: { mime: "image/jpeg" },
      },
    },
  );
  render(
    <Workers
      workspace={workspace}
      project="p1"
      client={{ loadPhoto }}
      compose={jest.fn()}
    />,
  );
  expect(loadPhoto).not.toHaveBeenCalled();
  fireEvent.press(
    screen.getByRole("button", { name: ru("View photo") + " (2)" }),
  );
  expect(loadPhoto).toHaveBeenCalledWith(
    "/api/evidence/attendance-photo/check_in_evidence",
  );
  await waitFor(() => expect(loadPhoto).toHaveBeenCalledTimes(1));
  fireEvent.press(screen.getByRole("button", { name: ru("Next") }));
  expect(loadPhoto).toHaveBeenCalledWith(
    "/api/evidence/attendance-photo/check_out_evidence",
  );
  fireEvent.press(screen.getByRole("button", { name: ru("Close") }));
  expect(screen.queryByRole("button", { name: ru("Next") })).toBeNull();
});

test("DeepSeek report assistance shows its summary and provider before review", async () => {
  workspace.ai = "deepseek";
  const summary = "Ограждение установлено; монтаж ждёт поставки кабеля.";
  mockRequest.mockImplementation(async (path) => {
    if (path !== "/ai/improve") throw new Error(`Unexpected request: ${path}`);
    return {
      id: "analysis-deepseek",
      provider: "deepseek",
      result: {
        completed: "Установлено ограждение.",
        problems: "Нет кабеля.",
        risks: ["Монтаж может задержаться."],
        missing_fields: [],
        summary,
        suggested_request: "Кабель",
      },
    };
  });
  render(
    <Form
      composer={{ kind: "report" }}
      workspace={workspace}
      project="p1"
      client={{ request: mockRequest } as any}
      onSaved={jest.fn()}
      onDirty={jest.fn()}
      onBusy={jest.fn()}
    />,
  );
  fireEvent.changeText(
    await screen.findByLabelText(ru("Notes for AI analysis")),
    "Установили ограждение, ждём кабель.",
  );
  fireEvent.press(
    screen.getByRole("button", { name: ru("Help structure this report") }),
  );
  await screen.findByText(summary);
  expect(screen.getByText(`DeepSeek · ${ru("AI suggestion · confirm all facts")}`)).toBeTruthy();
  expect(mockRequest).toHaveBeenCalledWith(
    "/ai/improve",
    "POST",
    expect.objectContaining({ project_id: "p1" }),
  );
});
