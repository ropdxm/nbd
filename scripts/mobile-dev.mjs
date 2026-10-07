import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { once } from "node:events";
import QRCode from "qrcode";
import { createApp } from "../server/app.mjs";
import { openDatabase } from "../server/db.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
process.chdir(root);
// --tunnel serves Metro through Expo's public tunnel and the API through Metro, for
// networks that stop phones reaching this computer (guest, campus or office Wi-Fi).
const tunnel = process.argv.includes("--tunnel");
const demo = process.argv.includes("--demo");
const interfaces = Object.entries(networkInterfaces()).filter(
  ([name]) => !/virtual|vethernet|wsl|docker|vmware|loopback/i.test(name),
);
const address = tunnel
  ? null
  : process.env.MOBILE_HOST ||
    interfaces
      .flatMap(([, list]) => list || [])
      .find(
        (i) =>
          i.family === "IPv4" &&
          !i.internal &&
          !i.address.startsWith("169.254."),
      )?.address;
if (!tunnel && !address)
  throw new Error(
    "No LAN address found. Connect to Wi-Fi, set MOBILE_HOST to your computer’s reachable IPv4 address, or use npm run mobile:tunnel.",
  );
if (address && !/^\d{1,3}(\.\d{1,3}){3}$/.test(address))
  throw new Error("MOBILE_HOST must be an IPv4 address.");
const apiPort = Number(process.env.MOBILE_API_PORT || 4175);
const metroPort = Number(process.env.MOBILE_METRO_PORT || 8081);
if (
  ![apiPort, metroPort].every(
    (p) => Number.isInteger(p) && p > 1024 && p < 65536,
  ) ||
  apiPort === metroPort
)
  throw new Error("Choose two different ports between 1025 and 65535.");
if (
  !existsSync(resolve("mobile/node_modules/expo/package.json")) ||
  (tunnel &&
    !existsSync(resolve("mobile/node_modules/@expo/ngrok/package.json")))
)
  throw new Error("Run npm --prefix mobile install first.");
async function phoneUrls() {
  if (!tunnel)
    return {
      endpoint:
        process.env.EXPO_PUBLIC_API_URL || `http://${address}:${apiPort}`,
      expoUrl: `exp://${address}:${metroPort}`,
    };
  // Metro's manifest carries the public tunnel host once Expo has connected it.
  const manifest = await fetch(`http://127.0.0.1:${metroPort}/`, {
    headers: { "expo-platform": "android" },
    signal: AbortSignal.timeout(5000),
  })
    .then((r) => r.json())
    .catch(() => null);
  const host = manifest?.extra?.expoClient?.hostUri;
  return typeof host === "string" && host.endsWith(".exp.direct")
    ? {
        endpoint: process.env.EXPO_PUBLIC_API_URL || `https://${host}`,
        expoUrl: `exp://${host}`,
      }
    : null;
}
const qrCode = (expoUrl) =>
  QRCode.toString(expoUrl, {
    type: "svg",
    margin: 2,
    color: { dark: "#242925", light: "#ffffff" },
  });
const connectingPage = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="10"><title>Siteflow · Подключение туннеля</title></head><body style="font:16px/1.65 system-ui,sans-serif;margin:10vh auto;max-width:560px;padding:0 16px;color:#242925;background:#f6f5f2"><h1>Туннель подключается…</h1><p>QR-код появится здесь автоматически, как только Expo подключит туннель. Если общий туннель Expo занят, попытки повторяются каждые 30 секунд.</p></body></html>`;
const db = openDatabase(
  process.env.DB_PATH || (demo ? "data/siteflow.db" : "data/client-local.db"),
  demo,
);
const app = createApp({ db, demo });
app.get("/", async (_req, res) => {
  const urls = await phoneUrls();
  if (!urls) return res.type("html").send(connectingPage);
  const { endpoint, expoUrl } = urls;
  const svg = await qrCode(expoUrl);
  res
    .type("html")
    .send(
      `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Siteflow · Открыть на телефоне</title><style>body{margin:0;background:#f6f5f2;color:#242925;font:16px/1.65 system-ui,sans-serif}main{max-width:640px;margin:7vh auto;padding:30px}header{font-weight:750;font-size:23px;letter-spacing:-1px}header span{display:inline-flex;width:34px;height:34px;background:#bd4929;color:white;align-items:center;justify-content:center;border-radius:9px;margin-right:10px}h1{font-size:40px;line-height:1.12;letter-spacing:-1.6px;margin:36px 0 16px}p{color:#6b7069}article{background:white;border:1px solid #e4e5df;padding:24px;border-radius:20px;display:flex;gap:28px;align-items:center;margin:30px 0}svg{width:190px;height:190px;flex-shrink:0}a{color:#bd4929}ol{padding-left:20px}li{margin:12px 0}code{font-size:13px;background:#ecece6;padding:4px 6px;border-radius:5px;overflow-wrap:anywhere}.note{font-size:13px}.pill{font-size:12px;background:#eaf2ec;padding:5px 10px;border-radius:7px;color:#35714f;display:inline-block}@media(max-width:540px){main{margin:2vh auto;padding:24px}h1{font-size:34px}article{flex-direction:column;text-align:center;gap:10px}}</style></head><body><main><header><span>S</span>siteflow</header><h1>Ваша стройка.<br>Всегда под рукой.</h1><p>Приложение для Android и iPhone готово к локальному тестированию. Откройте его на телефоне через Expo Go.</p><article>${svg}<div><span class="pill">Приложение для Android и iPhone</span><h2>Отсканируйте QR-код</h2><p>Используйте Expo Go на Android или камеру iPhone.</p><a href="${expoUrl}">Открыть в Expo Go ↗</a></div></article><ol><li>Установите <a href="https://expo.dev/go">Expo Go</a> на телефон (с поддержкой SDK 57).</li><li>${tunnel ? "Подключите телефон к интернету — подойдёт любая сеть, туннель проходит через интернет." : "Подключите телефон и компьютер к одной сети Wi-Fi. Если гостевая или университетская сеть блокирует соединение, запустите <code>npm run mobile:tunnel</code>."}</li><li>Для iPhone войдите в один аккаунт Expo на компьютере и в Expo Go: выполните <code>cd mobile</code>, затем <code>npx expo login</code>. Отсканируйте QR-код.</li><li>Войдите в учётную запись компании или создайте пространство компании. Язык можно изменить: <strong>Настройки → Язык → Қазақша</strong>.</li></ol><p class="note">Адрес API: <code>${endpoint}</code><br>Адрес Expo: <code>${expoUrl}</code><br>Во время проверки оставьте <code>npm run ${tunnel ? "mobile:tunnel" : "mobile"}</code> запущенным.</p><p class="note">Это страница запуска для разработки. APK, TestFlight и сборки для магазинов настраиваются отдельно; приложение ещё не опубликовано.</p></main></body></html>`,
    );
});
app.get("/mobile-qr.svg", async (_req, res) => {
  const urls = await phoneUrls();
  if (!urls) return res.sendStatus(503);
  res.type("svg").send(await qrCode(urls.expoUrl));
});
// Through the tunnel the phone reaches the API via Metro, so it stays on loopback.
const server = app.listen(apiPort, tunnel ? "127.0.0.1" : "0.0.0.0");
try {
  await once(server, "listening");
} catch (error) {
  db.close();
  if (error.code !== "EADDRINUSE") throw error;
  console.error(
    `\nMobile API port ${apiPort} is already in use. Another mobile launcher may still be running.\nStop it with Ctrl+C in its terminal, then run npm run ${tunnel ? "mobile:tunnel" : "mobile"} again.\nIf it is already running correctly, use http://127.0.0.1:${apiPort} to open its phone launcher.\n`,
  );
  process.exit(1);
}
const apiProxy = `http://127.0.0.1:${apiPort}`;
const lan = tunnel ? null : await phoneUrls();
console.log(
  tunnel
    ? `\nSiteflow mobile API: ${apiProxy}, served to the phone through the Metro tunnel\nPhone launcher: http://127.0.0.1:${apiPort} (the QR code appears once the tunnel connects)\nAnyone with the tunnel address can reach this local demo while this command runs.\n`
    : `\nSiteflow mobile API: ${lan.endpoint}\nPhone launcher: http://127.0.0.1:${apiPort}\nExpo Go: ${lan.expoUrl}\nLocal demo is accessible on this LAN while this command runs.\n`,
);
const require = createRequire(resolve("mobile/package.json"));
const expoCli = require.resolve("expo/bin/cli");
const retrySeconds = 30;
let child,
  retryTimer,
  attempt = 1,
  stopping = false;
function startExpo() {
  const startedAt = Date.now();
  child = spawn(
    process.execPath,
    [
      expoCli,
      "start",
      tunnel ? "--tunnel" : "--lan",
      "--port",
      String(metroPort),
    ],
    {
      cwd: resolve("mobile"),
      stdio: "inherit",
      windowsHide: true,
      env: {
        ...process.env,
        ...(process.env.EXPO_PUBLIC_API_URL
          ? {
              EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
              EXPO_PUBLIC_API_VIA_METRO: "false",
            }
          : tunnel
            ? {
                SITEFLOW_API_PROXY: apiProxy,
                EXPO_PUBLIC_API_VIA_METRO: "true",
              }
            : {
                EXPO_PUBLIC_API_URL: lan.endpoint,
                REACT_NATIVE_PACKAGER_HOSTNAME: address,
              }),
      },
    },
  );
  child.on("exit", (code) => {
    // Expo's shared tunnel is often full (ngrok ERR_NGROK_108). Expo then exits during
    // startup, having given up on the tunnel within about 40 s, so start it again.
    if (tunnel && code && Date.now() - startedAt < 90000 && !stopping) {
      attempt++;
      console.log(
        `\nExpo's shared tunnel is not available right now (usually ERR_NGROK_108: its ngrok account is full).\nRetrying in ${retrySeconds} s, attempt ${attempt}. Press Ctrl+C to stop.\n`,
      );
      retryTimer = setTimeout(startExpo, retrySeconds * 1000);
      return;
    }
    stop(code || 0);
  });
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
}
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  clearTimeout(retryTimer);
  child?.kill();
  server.close();
  db.close();
  process.exitCode = code;
}
// Restart only the API after server configuration changes while preserving Metro's tunnel.
if (!process.argv.includes("--api-only")) startExpo();
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
