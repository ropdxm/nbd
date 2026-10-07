import { t, getLanguage, getLocale } from "./i18n";
import * as SecureStore from "expo-secure-store";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import Constants from "expo-constants";
import { MAX_PHOTO_BYTES } from "../../shared/photo-rules";

export type Connection = { endpoint: string; token: string };
const sessionKey = "siteflow.session.v1";
// `npm run mobile:tunnel` serves the API through Metro, so it shares the bundle's public host.
const metroHost = Constants.expoConfig?.hostUri;
export const defaultEndpoint = Constants.expoConfig?.extra?.requireHttps
  ? Constants.expoConfig?.extra?.apiUrl || process.env.EXPO_PUBLIC_API_URL || ""
  : process.env.EXPO_PUBLIC_API_URL ||
    (process.env.EXPO_PUBLIC_API_VIA_METRO === "true" && metroHost
      ? `https://${metroHost}`
      : "");
export const loadConnection = async (): Promise<Connection | null> => {
  const saved = await SecureStore.getItemAsync(sessionKey);
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    await SecureStore.deleteItemAsync(sessionKey);
    return null;
  }
};
export const saveConnection = (value: Connection) =>
  SecureStore.setItemAsync(sessionKey, JSON.stringify(value));
export const clearConnection = () => SecureStore.deleteItemAsync(sessionKey);
export function normalizeEndpoint(raw: string) {
  const url = new URL(raw.trim());
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["", "/"].includes(url.pathname)
  ) {
    throw new Error(
      t(
        "Enter a server address like https://siteflow.example.com, without a path or password.",
      ),
    );
  }
  if (Constants.expoConfig?.extra?.requireHttps && url.protocol !== "https:")
    throw new Error(t("Use an HTTPS server for production."));
  return url.origin;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export class Client {
  constructor(
    public readonly endpoint: string,
    public readonly token = "",
  ) {}
  async request<T = any>(
    path: string,
    method = "GET",
    body?: unknown,
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(this.endpoint + "/api" + path, {
        method,
        signal: controller.signal,
        credentials: "omit",
        headers: {
          "X-Siteflow-Client": "mobile",
          "Accept-Language": getLanguage(),
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(this.token ? { Authorization: "Bearer " + this.token } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const content = await response.text();
      let result;
      try {
        result = JSON.parse(content);
      } catch {
        throw new Error(
          t(
            "This address did not return a Siteflow API response. Check the server address.",
          ),
        );
      }
      if (!response.ok)
        throw new ApiError(
          result.error || t("Request failed."),
          response.status,
        );
      return result as T;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" ||
          // expo/fetch (installed globally since SDK 57) reports "fetch failed: …".
          /Network request failed|Failed to fetch|fetch failed/.test(
            error.message,
          ))
      ) {
        throw new Error(
          t(
            "Cannot connect right now. Check your internet connection and try again. Your form is still open.",
          ),
        );
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  imageSource(uri: string) {
    // Never attach the session to external sample images.
    return uri.startsWith("/api/")
      ? {
          uri: this.endpoint + uri,
          headers: { Authorization: "Bearer " + this.token },
        }
      : { uri };
  }
  async loadPhoto(uri: string): Promise<{ uri: string; dispose: () => void }> {
    if (/^(file:|content:|data:image\/)/.test(uri))
      return { uri, dispose: () => {} };
    const privatePhoto = uri.startsWith("/api/");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(privatePhoto ? this.endpoint + uri : uri, {
        credentials: "omit",
        signal: controller.signal,
        headers: {
          "ngrok-skip-browser-warning": "true",
          ...(privatePhoto
            ? {
                Authorization: "Bearer " + this.token,
                "X-Siteflow-Client": "mobile",
                "Accept-Language": getLanguage(),
              }
            : {}),
        },
      });
      if (response.status === 401)
        throw new ApiError(
          t("Your session has expired. Please sign in again."),
          401,
        );
      if (
        !response.ok ||
        !/^image\/(jpeg|png|webp)(;|$)/.test(
          response.headers.get("content-type") || "",
        )
      )
        throw new Error();
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > MAX_PHOTO_BYTES)
        throw new ApiError(
          t(
            "Photo exceeds 1.5 MB. Ask your administrator to migrate older photos.",
          ),
          413,
        );
      const directory = new Directory(Paths.cache, "siteflow-photos");
      directory.create({ intermediates: true, idempotent: true });
      const extension = response.headers
        .get("content-type")!
        .split("/")[1]
        .split(";")[0];
      const file = new File(
        directory,
        `photo-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`,
      );
      try {
        file.write(bytes);
      } catch (error) {
        if (file.exists) file.delete();
        throw error;
      }
      return {
        uri: file.uri,
        dispose: () => {
          if (file.exists) file.delete();
        },
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new Error(t("Could not load photo. Close and try again."));
    } finally {
      clearTimeout(timeout);
    }
  }

  async shareExport(
    kind: string,
    format: "pdf" | "xlsx",
    project = "",
    id = "",
  ) {
    const directory = new Directory(Paths.cache, "siteflow-exports");
    directory.create({ intermediates: true, idempotent: true });
    const destination = new File(
      directory,
      `siteflow-${kind}-${Date.now()}.${format}`,
    );
    try {
      const file = await File.downloadFileAsync(
        this.endpoint +
          `/api/export/${format}?kind=${encodeURIComponent(kind)}&project_id=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`,
        destination,
        {
          headers: {
            Authorization: "Bearer " + this.token,
            "Accept-Language": getLanguage(),
          },
        },
      );
      if (!(await Sharing.isAvailableAsync()))
        throw new Error(t("File sharing is unavailable on this device."));
      await Sharing.shareAsync(file.uri, {
        mimeType:
          format === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        UTI:
          format === "pdf"
            ? "com.adobe.pdf"
            : "org.openxmlformats.spreadsheetml.sheet",
        dialogTitle: t("Share Siteflow export"),
      });
    } finally {
      if (destination.exists) destination.delete();
    }
  }
}
