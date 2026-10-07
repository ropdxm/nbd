import type { ExpoConfig } from "expo/config";

const development = process.env.APP_VARIANT !== "production";
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() || "";
if (!development) {
  let valid = false;
  try {
    const url = new URL(apiUrl);
    valid =
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      ["", "/"].includes(url.pathname) &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {}
  if (!valid)
    throw new Error(
      "Release builds require EXPO_PUBLIC_API_URL=https://<deployed-domain> (no path or credentials).",
    );
}
const config: ExpoConfig = {
  name: "Siteflow",
  slug: "siteflow-mobile",
  owner: "ropdxm",
  version: "0.1.0",
  scheme: "siteflow",
  platforms: ["ios", "android"],
  orientation: "default",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  extra: {
    requireHttps: !development,
    apiUrl,
    eas: { projectId: "07f1ffea-60ff-4d04-b291-024d1afc584d" },
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.siteflow.construction",
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      ...(development
        ? {
            NSLocalNetworkUsageDescription:
              "Подключение к серверу Siteflow в вашей сети Wi-Fi.",
            NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
          }
        : {}),
    },
  },
  android: {
    package: "com.siteflow.construction",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#c64f2e",
    },
  },
  plugins: [
    "expo-secure-store",
    "expo-sharing",
    "expo-font",
    [
      "expo-splash-screen",
      {
        image: "./assets/icon.png",
        imageWidth: 88,
        backgroundColor: "#f6f5f2",
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "Выберите фотографии строительства для добавления к объекту.",
        cameraPermission:
          "Снимайте ход строительства для фотоотчётов по объекту.",
        microphonePermission: false,
      },
    ],
    [
      "expo-build-properties",
      { android: { usesCleartextTraffic: development } },
    ],
  ],
};
export default config;
