import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react-native";
import { jest, beforeEach, afterAll, test, expect } from "@jest/globals";
import { Client } from "../src/api";
import { PhotoButton } from "../src/photos";
import { Form } from "../src/forms";
import { setLanguage } from "../src/i18n";
import { translate } from "../../shared/messages";
import { MAX_PHOTO_BYTES, base64Bytes } from "../../shared/photo-rules";
const ru = (key: string) => translate("ru", key);
const mockFiles: any[] = [];
const mockSave = jest.fn<(...args: any[]) => Promise<any>>();
const mockResize = jest.fn();
jest.mock("@expo/vector-icons/Ionicons", () => "Icon");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  Directory: class {
    create() {}
  },
  File: class {
    uri = "file:///cache/photo-" + mockFiles.length;
    exists = false;
    write = jest.fn((bytes: Uint8Array) => {
      this.exists = true;
      this.bytes = bytes;
    });
    delete = jest.fn(() => {
      this.exists = false;
    });
    bytes?: Uint8Array;
    constructor() {
      mockFiles.push(this);
    }
  },
}));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: "file:///camera/input.heic", width: 5000, height: 3000 }],
  })),
}));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: mockResize,
      renderAsync: async () => ({ saveAsync: mockSave }),
    }),
  },
}));
const fetchBefore = global.fetch;
const mockFetch = jest.fn<typeof fetch>();
beforeEach(async () => {
  jest.clearAllMocks();
  mockFiles.length = 0;
  global.fetch = mockFetch;
  await setLanguage("ru");
});
afterAll(() => {
  global.fetch = fetchBefore;
});
function response(status = 200, type = "image/jpeg", size = 3) {
  return {
    status,
    ok: status === 200,
    headers: { get: () => type },
    arrayBuffer: async () => new Uint8Array(size).fill(7).buffer,
  } as unknown as Response;
}

test("private photo is fetched with its bearer session, displayed from a cache file and deleted on release", async () => {
  mockFetch.mockResolvedValue(response());
  const client = new Client("https://app.example.test", "private-session");
  const photo = await client.loadPhoto("/api/photos/one");
  expect(mockFetch).toHaveBeenCalledWith(
    "https://app.example.test/api/photos/one",
    expect.objectContaining({
      credentials: "omit",
      headers: expect.objectContaining({
        Authorization: "Bearer private-session",
        "ngrok-skip-browser-warning": "true",
      }),
    }),
  );
  expect(photo.uri).toMatch(/^file:/);
  expect(mockFiles[0].bytes.length).toBe(3);
  photo.dispose();
  photo.dispose();
  expect(mockFiles[0].delete).toHaveBeenCalledTimes(1);
});

test("sample photos never receive the session, while capture previews need no download", async () => {
  mockFetch.mockResolvedValue(response());
  const client = new Client("https://app.example.test", "private-session");
  await client.loadPhoto("https://sample.example.test/image.jpg");
  const headers = mockFetch.mock.calls[0][1]!.headers as Record<string, string>;
  expect(headers.Authorization).toBeUndefined();
  await client.loadPhoto("file:///camera/photo.jpg");
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test("expired sessions, HTML tunnel pages, failed downloads and oversized photos cannot produce a misleading image", async () => {
  const client = new Client("https://app.example.test", "session");
  mockFetch.mockResolvedValue(response(401));
  await expect(client.loadPhoto("/api/photos/one")).rejects.toMatchObject({
    status: 401,
  });
  mockFetch.mockResolvedValue(response(200, "text/html"));
  await expect(client.loadPhoto("/api/photos/one")).rejects.toThrow(
    ru("Could not load photo. Close and try again."),
  );
  mockFetch.mockRejectedValue(new TypeError("fetch failed"));
  await expect(client.loadPhoto("/api/photos/one")).rejects.toThrow(
    ru("Could not load photo. Close and try again."),
  );
  mockFetch.mockResolvedValue(response(200, "image/jpeg", MAX_PHOTO_BYTES + 1));
  await expect(client.loadPhoto("/api/photos/one")).rejects.toMatchObject({
    status: 413,
  });
  expect(mockFiles).toHaveLength(0);
});

test("viewer downloads only on opening, uses local images, navigates and clears cached photos", async () => {
  mockFetch.mockResolvedValue(response());
  const client = new Client("https://app.example.test", "session");
  render(
    <PhotoButton
      client={client}
      photos={[
        { uri: "/api/photos/one", caption: "First" },
        { uri: "/api/photos/two", caption: "Second" },
      ]}
    />,
  );
  expect(mockFetch).not.toHaveBeenCalled();
  fireEvent.press(
    screen.getByRole("button", { name: ru("View photo") + " (2)" }),
  );
  const first = await screen.findByLabelText("First");
  expect(first.props.source.uri).toMatch(/^file:/);
  fireEvent.press(screen.getByRole("button", { name: ru("Next") }));
  await screen.findByLabelText("Second");
  expect(mockFiles[0].exists).toBe(false);
  fireEvent.press(screen.getByRole("button", { name: ru("Close") }));
  expect(mockFiles[1].exists).toBe(false);
});

test("viewer recovers after a failed load, and an image finishing after close is discarded", async () => {
  const dispose = jest.fn();
  let resolve!: (value: any) => void;
  const loadPhoto = jest
    .fn<(uri: string) => Promise<any>>()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
  render(
    <PhotoButton
      client={{ loadPhoto } as any}
      photos={[{ uri: "/api/photos/one", caption: "First" }]}
    />,
  );
  fireEvent.press(
    screen.getByRole("button", { name: ru("View photo") + " (1)" }),
  );
  await screen.findByText("Offline");
  fireEvent.press(screen.getByRole("button", { name: ru("Close") }));
  fireEvent.press(
    screen.getByRole("button", { name: ru("View photo") + " (1)" }),
  );
  fireEvent.press(screen.getByRole("button", { name: ru("Close") }));
  await act(async () => resolve({ uri: "file:///late.jpg", dispose }));
  expect(dispose).toHaveBeenCalled();
});

test("native upload progressively compresses a large photo and sends only a copy within 1.5 MB", async () => {
  const tooBig = "A".repeat(2_100_000),
    small = "A".repeat(1000);
  mockSave
    .mockResolvedValueOnce({ uri: "file:///large.jpg", base64: tooBig })
    .mockResolvedValueOnce({ uri: "file:///small.jpg", base64: small });
  const request = jest.fn<(...args: any[]) => Promise<any>>(async () => ({}));
  const workspace = {
    user: { id: "user", name: "Foreman", role: "foreman" },
    records: [{ id: "p1", kind: "project", data: { name: "Site" } }],
  } as any;
  render(
    <Form
      composer={{ kind: "photo" }}
      workspace={workspace}
      project="p1"
      client={{ endpoint: "https://app.example.test", request } as any}
      onSaved={jest.fn()}
      onDirty={jest.fn()}
      onBusy={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByRole("button", { name: ru("Library") }));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
  expect(mockResize).toHaveBeenNthCalledWith(1, { width: 2400 });
  expect(mockResize).toHaveBeenNthCalledWith(2, { width: 1800 });
  fireEvent.changeText(
    screen.getByLabelText(ru("Photo caption")),
    "Test photo",
  );
  fireEvent.press(screen.getByRole("button", { name: ru("Upload photo") }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const payload = request.mock.calls[0][2].data.data_url.split(",")[1];
  expect(base64Bytes(payload)).toBeLessThanOrEqual(MAX_PHOTO_BYTES);
  expect(payload).toBe(small);
});
