# Siteflow for Android and iPhone

Russian is the default language. Choose **Қазақша** in **Настройки → Язык** (on mobile, tap the account icon or **Ещё → Настройки и подключение**). The choice is saved per device and retained after restarting or signing out. Screens, controls, statuses, errors, generated report guidance and export headers support both languages. Entered notes, names and previously saved reports retain their original language. Dates/times use Kazakhstan locales and UTC+5; budgets are in KZT (₸).

The shared catalog is in `shared/messages.ts`. Native preferences use AsyncStorage; web preferences use localStorage. API clients send `Accept-Language: ru` or `kk`; export links also accept `lang=ru|kk`. Unsupported or missing languages default to Russian. AI drafts record their generation language alongside their original input.

React Native with Expo SDK 57. This app renders native views and uses the shared Express API. It is a separate app from the desktop PWA; there is no WebView wrapper.

## Test on your phone

From the repository root, using Node 24+:

```powershell
npm install
npm --prefix mobile install
npm run mobile
```

Open **http://127.0.0.1:4175** on your computer for the QR code. Install [Expo Go](https://expo.dev/go) compatible with SDK 57 on Android or iPhone, connect both devices to the same Wi-Fi, then scan the code. On a physical iPhone, sign into the same Expo account in the CLI and Expo Go. See [Expo’s sign-in requirement](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/). The CLI is currently signed in as `ropdxm`.

The command runs the API on port **4175**, bound to the LAN, and Expo Metro on **8081**. It automatically puts the computer's LAN address into `EXPO_PUBLIC_API_URL`. The existing web app remains at port 4173. Keep the command running during testing. Allow the Node process through your private-network firewall if Windows asks. Guest Wi-Fi/client isolation can prevent devices reaching each other.

Sign in with your company account or register a company to create an empty workspace. The server address is configured at launch/build time. Demo data requires the explicit developer option `--demo`; it is disabled by default.

Override network selection when needed:

```powershell
$env:MOBILE_HOST = '192.168.1.10' # This computer's actual Wi-Fi/LAN address
npm run mobile
```

Optional variables: `MOBILE_API_PORT`, `MOBILE_METRO_PORT`, `DB_PATH`. By default this command uses `data/client-local.db`. `127.0.0.1` on a physical phone refers to the phone, not the computer.

### Guest, campus or office Wi-Fi

These networks often stop devices reaching each other: Expo Go loads for a while, then shows “Something went wrong”. Either share one network the phone can reach (a phone hotspot, or Windows **Mobile hotspot** with the phone connected to the computer), or use the tunnel:

```powershell
npm run mobile:tunnel
```

This starts Metro behind Expo's public `*.exp.direct` tunnel (`@expo/ngrok`) and forwards `/api` from Metro to the API, which then listens only on `127.0.0.1`. The app takes its API address from the tunnel host, so the phone only needs internet access. The launcher at http://127.0.0.1:4175 shows the QR code once the tunnel connects. Loading is slower than on a LAN, and the API is reachable through the tunnel while this command runs; company data requires a session.

Expo's tunnel runs on Expo's shared ngrok account, which has no uptime guarantee and is often full (`CommandError: failed to start tunnel`, ngrok `ERR_NGROK_108`; see [expo/expo#43335](https://github.com/expo/expo/issues/43335)). When Expo gives up during startup, `mobile:tunnel` starts it again every 30 seconds until a slot frees up; the API keeps running meanwhile. A personal ngrok or Cloudflare address is not a drop-in replacement: Expo Go on iPhone (SDK 57) reportedly rejects packager hosts other than `*.exp.direct` with “Hostname could not be verified”. For a dependable iPhone demo, distribute a TestFlight build instead.

To let someone elsewhere try the app, send them the `exp://…exp.direct` address from the launcher; in Expo Go they choose **Enter URL manually**. On iPhone, Expo Go must be signed in to the same Expo account as the CLI (`npx expo whoami`), so use a separate demo account rather than a personal one.

## Native workflows

- Bottom tabs for Today, Projects, Reports, Requests and More; project switcher, safe areas, Android back handling, pull to refresh and keyboard-aware forms.
- Company sign-up, sign-in, account details and sign-out. Session tokens are stored with Expo SecureStore, with the same 24-hour expiry and server revocation as web sessions.
- Project creation and editing; workers, attendance and equipment check-in/out; daily equipment work/idle logs.
- Report drafts, local text draft restoration, assistant suggestions with explicit review, submission, correction and manager approval.
- Purchase requests, roles and controlled transitions, comments, suggested requests from reports.
- Native camera and photo picker. iPhone HEIC photos are converted to JPEG and large images resized to 2,400 px before uploading; the uploaded copy is preserved by the backend.
- Protected photo viewing, camera/NVR links through the operating system, PDF/Excel exports through the native share sheet.

Staff administration and company settings are available to authorized roles. Local report text is stored in AsyncStorage under server/user/project keys; it is **not encrypted or a background sync queue**. Photos and attendance require a connection. Photos use private Supabase Storage through the authenticated API, with a 1,500,000-byte file cap. No native push notifications, full offline sync, GPS or biometrics have been added.

## Validate

```powershell
npm run typecheck
npm test
npx expo-doctor
npm run export
```

`export` compiles both Android and iOS JavaScript/Hermes bundles into `mobile/dist/`. It does **not** create an APK, IPA, signed build, or prove physical device behavior. Native component tests exercise sign-in, explicit assistant review, report submission, role controls and local draft restoration with mocked native services/API. Run the root `npm test` for actual API bearer-session, permissions, workflows, upload and export checks. The root Playwright tests cover the existing web app, not native device UI.

On a phone, verify: sign-in → select a project → create/restore/submit a report → manager approval; request creation and procurement transitions; check-in/out; denied and granted camera permissions; photo upload; PDF/Excel sharing; background/resume and session expiry. Both portrait and landscape use safe areas and scrollable content.

## Installable builds

The verified Android APK is saved at **`../artifacts/siteflow-0.1.0.apk`** (70.5 MB). Transfer this one file to an Android phone, open it, and allow installation from the app used to open the file if Android asks. It requires Android **7.0 or newer**; Expo Go is not needed. The signature, embedded application bundle, HTTPS configuration and absence of backend secrets were checked. Camera, keyboard and photo rendering still require a physical-device check.

`eas.json` includes Android APK preview, iOS internal preview, iOS simulator, and production store profiles. The project is linked to [@ropdxm/siteflow-mobile](https://expo.dev/accounts/ropdxm/projects/siteflow-mobile); Android signing credentials are managed by EAS. Preview and production builds require a reachable HTTPS API. In this repository without Git, include the root `shared/` source using `EAS_PROJECT_ROOT`:

```powershell
cd mobile
$env:EAS_NO_VCS = '1'
$env:EAS_PROJECT_ROOT = (Resolve-Path '..').Path
$env:EXPO_PUBLIC_API_URL = 'https://your-deployed-domain.example'
npx eas-cli@24.8.0 env:set preview --name EXPO_PUBLIC_API_URL --value $env:EXPO_PUBLIC_API_URL --visibility plaintext --non-interactive
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview
```

For store binaries: `npx eas-cli@latest build --platform all --profile production`. Set `EXPO_PUBLIC_API_URL` in the matching EAS environment. `.easignore` uploads only `mobile/` and `shared/`, excluding server environment files, databases, backups and signing files. Never put Supabase or AI secret keys in Expo public variables; they belong only in the backend environment.

Android preview produces an installable APK with its JavaScript included; production uses AAB. Expo Go is not needed for the APK. Physical iOS preview requires Apple signing/provisioning and registered devices. TestFlight/App Store distribution requires your Apple Developer account. See [Expo's internal distribution guide](https://docs.expo.dev/build/internal-distribution/). Preview and production enforce HTTPS and disable Android cleartext traffic.

The current Android preview uses the development HTTPS tunnel until the permanent backend is deployed. Keep the PC and `npm run mobile:tunnel` running to use it; a changed tunnel address requires a new APK. Before customer handover, set the permanent domain and rebuild. Store publication and physical-device checks remain separate steps.
