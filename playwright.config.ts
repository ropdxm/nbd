import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "ui.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 1440, height: 1050 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node server/app.mjs",
    url: "http://127.0.0.1:3100",
    env: {
      PORT: "3100",
      DB_PATH: ":memory:",
      DEMO_MODE: "true",
      VITE_ENABLE_DEMO: "true",
    },
    reuseExistingServer: false,
    timeout: 60000,
  },
});
