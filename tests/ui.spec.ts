import sharp from "sharp";
import { translate } from "../shared/messages";
const ru = (key: string) => translate("ru", key);
const kk = (key: string) => translate("kk", key);
import { test, expect } from "@playwright/test";

test("Russian is default; Kazakh setting updates UI, survives reload, and fits a phone", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.request.post("/api/auth/demo", { data: { role: "director" } });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: ru("Site overview") }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await page.getByRole("button", { name: ru("Settings"), exact: true }).click();
  await page.getByLabel(ru("Language"), { exact: true }).selectOption("kk");
  await expect(
    page.getByRole("heading", { name: kk("App language") }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "kk");
  await expect(page.locator(".page-heading .eyebrow")).not.toContainText(
    /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun|M\d{2})\b/,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByLabel(kk("Language"), { exact: true })).toHaveValue(
    "kk",
    { timeout: 15000 },
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByLabel(kk("Language"), { exact: true }).selectOption("ru");
  await expect(
    page.getByRole("heading", { name: ru("App language") }),
  ).toBeVisible();
});

test("desktop navigation, project scope, report creation and review", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: ru("Site overview") }),
  ).toBeVisible({ timeout: 15000 });
  await page.screenshot({
    path: "test-results/desktop-overview.png",
    fullPage: true,
  });
  await page.getByLabel(ru("Project filter")).selectOption("p1");
  await expect(
    page.getByRole("button", { name: /Northgate Business Center/ }),
  ).toHaveCount(0);
  await page.getByLabel(ru("Project filter")).selectOption("");
  await expect(page.getByRole("button", { name: ru("Create report"), exact: true })).toHaveCount(0);
  await page.request.post("/api/auth/demo", { data: { role: "foreman" } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: ru("Create report"), exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const title = "Browser report " + Date.now();
  await dialog.getByLabel(ru("Report title")).fill(title);
  await dialog.getByLabel(ru("Work zone")).fill("Tower A, Level 2");
  await dialog
    .getByLabel(ru("Notes for AI analysis"))
    .fill("12 workers installed cable trays. Not enough cable.");
  await dialog.getByRole("button", { name: ru("Structure my report") }).click();
  await expect(
    dialog.getByText(ru("Rules-based draft"), { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: ru("Use this draft for review") })
    .click();
  await dialog.getByLabel(ru("Workers present")).fill("12");
  await dialog.getByRole("button", { name: ru("Save report draft") }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: ru("Daily reports"), exact: true })
    .first()
    .click();
  await page.getByLabel(ru("Search this view")).fill(title);
  await page
    .getByRole("button", { name: new RegExp(title) })
    .first()
    .click();
  await page
    .getByRole("button", { name: ru("Submit for approval"), exact: true })
    .click();
  await expect(page.getByRole("button", { name: ru("Approve"), exact: true })).toHaveCount(0);
  await page.getByLabel(ru("Close dialog")).click();
  await page.request.post("/api/auth/demo", { data: { role: "director" } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByLabel(ru("Search this view")).fill(title);
  await page.getByRole("button", { name: new RegExp(title) }).first().click();
  await expect(
    page.getByRole("button", { name: ru("Approve"), exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: ru("Approve"), exact: true }).click();
  await expect(page.getByText(/Согласовано .*\d{2}:\d{2}/)).toBeVisible();
  await page.getByLabel(ru("Close dialog")).click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByLabel(ru("Search this view")).fill(title);
  await expect(page.locator("tbody .badge-approved")).toBeVisible();
  await page
    .getByRole("button", { name: ru("Procurement"), exact: false })
    .first()
    .click();
  await page.getByRole("button", { name: ru("Board"), exact: true }).click();
  await expect(page.locator(".kanban")).toBeVisible();
  await page
    .getByRole("button", { name: ru("Site cameras"), exact: true })
    .first()
    .click();
  await expect(
    page.getByText(ru("Camera not connected")).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile navigation, dialog layout, and user account creation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: ru("Site overview") }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/mobile-overview.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByLabel(ru("Open navigation")).click();
  await page
    .getByRole("button", { name: ru("Workforce"), exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: ru("Workforce") }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: ru("Add worker"), exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel(ru("Close dialog")).click();
  await page.getByLabel(ru("Account menu")).click();
  await page
    .getByRole("button", { name: ru("Sign out / create a company") })
    .click();
  await page
    .getByRole("button", { name: ru("Create a company workspace") })
    .click();
  await page.getByLabel(ru("Your name")).fill("Test Builder");
  await page.getByLabel(ru("Company name")).fill("Fresh Construction");
  await page
    .getByLabel(ru("Email address"))
    .fill("browser-" + Date.now() + "@example.test");
  await page
    .getByLabel(ru("Password"), { exact: true })
    .fill("SiteflowBrowser123!");
  await page
    .getByRole("button", { name: ru("Create workspace"), exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: ru("Site overview") }),
  ).toBeVisible();
  await expect(
    page.getByText(ru("Your next project starts here")),
  ).toBeVisible();
  await page.getByLabel(ru("Open navigation")).click();
  await page.getByRole("button", { name: ru("Projects"), exact: true }).click();
  await page
    .getByRole("button", { name: ru("New project"), exact: true })
    .click();
  await page
    .getByLabel(ru("Project name"), { exact: true })
    .fill("First real project");
  await page.getByLabel(ru("Location"), { exact: true }).fill("Almaty");
  await expect(page.getByLabel(ru("Short code"))).toHaveCount(0);
  await page
    .getByRole("button", { name: ru("Create project"), exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "First real project" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("operator sees assigned equipment and records photo-backed arrival, work and departure", async ({
  page,
}) => {
  await page.request.post("/api/auth/demo", { data: { role: "operator" } });
  await page.goto("/#/equipment", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: ru("Equipment"), exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator("nav")
      .getByRole("button", { name: ru("Daily reports"), exact: true }),
  ).toHaveCount(0);
  const card = page.locator(".equipment-card").first();
  const previousEvents = await card
    .locator('a[href*="/api/evidence/"]')
    .count();
  const image = await sharp({
    create: { width: 4, height: 4, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  for (const action of [
    "check_in",
    "start",
    "pause",
    "resume",
    "stop",
    "check_out",
  ]) {
    await card
      .getByRole("button", {
        name: action === "check_in" ? ru("Check in") : ru("Record event"),
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(ru("Action"), { exact: true }).selectOption(action);
    if (action === "pause")
      await dialog
        .getByLabel(ru("Downtime reason"), { exact: true })
        .fill("Restroom");
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "evidence.png",
      mimeType: "image/png",
      buffer: image,
    });
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog).not.toBeVisible();
  }
  await card.locator("summary").click();
  await expect(
    card.getByRole("link", { name: ru("Photo evidence") }),
  ).toHaveCount(previousEvents + 6);
  await page.screenshot({
    path: "artifacts/equipment-control.png",
    fullPage: true,
  });
});

test("required labels agree with browser validation and optional report fields can be left empty", async ({
  page,
}) => {
  await page.request.post("/api/auth/demo", { data: { role: "foreman" } });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: ru("Create report"), exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: ru("Structure my report") })).toBeDisabled();
  const title = "Minimal report " + Date.now();
  const required = dialog.getByLabel(ru("Report title"), { exact: true });
  await expect(required).toHaveAttribute("required", "");
  await expect(required).toHaveAttribute("aria-description", ru("Required"));
  await expect(
    dialog.getByLabel(ru("Weather"), { exact: true }),
  ).toHaveAttribute("aria-description", ru("Optional"));
  await dialog
    .getByLabel(ru("Weather"), { exact: true })
    .selectOption("__other");
  await expect(
    dialog.getByLabel(ru("Specify other"), { exact: true }),
  ).toHaveAttribute("required", "");
  await expect(
    dialog.getByLabel(ru("Specify other"), { exact: true }),
  ).toHaveAttribute("aria-description", ru("Required"));
  await dialog.getByLabel(ru("Weather"), { exact: true }).selectOption("");
  await dialog.getByRole("button", { name: ru("Save report draft") }).click();
  await expect(dialog.getByLabel(ru("Notes for AI analysis"))).toBeFocused();
  await required.fill(title);
  await dialog.getByLabel(ru("Work zone"), { exact: true }).fill("Zone A");
  await dialog.getByLabel(ru("Notes for AI analysis")).fill("Installed fence.");
  await dialog.getByLabel(ru("Workers present"), { exact: true }).fill("");
  await dialog
    .getByLabel(ru("Completed works — final report"), { exact: true })
    .fill("");
  await dialog.getByRole("button", { name: ru("Save report draft") }).click();
  await expect(dialog).not.toBeVisible();
  const bootstrap = await (await page.request.get("/api/bootstrap")).json();
  const report = bootstrap.records.find((r: any) => r.data.title === title);
  expect(report.data.completed).toBe("Installed fence.");
  expect(report.data.workers).toBe(0);
  expect(report.data.weather).toBe("");
});

test("director builds a project Gantt chart and can download the production journal", async ({ page }) => {
  await page.goto("/#/projects", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Riverside Residence/ }).first().click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: ru("Project Gantt chart") })).toBeVisible();
  await dialog.getByRole("button", { name: ru("Add schedule task") }).click();
  dialog = page.getByRole("dialog");
  const taskTitle = "Facade milestone " + Date.now();
  await dialog.getByLabel(ru("Task title")).fill(taskTitle);
  await dialog.getByLabel(ru("Start date"), { exact: true }).fill("2027-04-01");
  await dialog.getByLabel(ru("End date"), { exact: true }).fill("2027-04-10");
  await dialog.getByLabel(ru("Progress %")).fill("35");
  await expect(dialog.getByLabel(ru("Project / construction site"))).toHaveValue("p1");
  const taskResponse = page.waitForResponse((response) => response.url().includes("/api/records/task") && response.request().method() === "POST");
  await dialog.getByRole("button", { name: ru("Create task") }).click();
  const saved = await taskResponse;
  expect(saved.status(), JSON.stringify(await saved.json())).toBe(201);
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: /Riverside Residence/ }).first().click();
  dialog = page.getByRole("dialog");
  await expect(dialog.locator(".gantt-row", { hasText: taskTitle })).toBeVisible();
  await expect(dialog.getByRole("link", { name: ru("Download PDF") })).toHaveAttribute("href", /kind=journal&project_id=p1/);
  await expect(dialog.getByRole("link", { name: ru("Download Excel") })).toHaveAttribute("href", /kind=journal&project_id=p1/);
});

test("browser worker form enforces occupation and phone format while keeping phone optional", async ({
  page,
}) => {
  await page.goto("/#/workforce", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: ru("Add worker"), exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const title = "Welder " + Date.now();
  await dialog.getByLabel(ru("Full name"), { exact: true }).fill(title);
  const trade = dialog.getByLabel(ru("Trade / specialization"), {
    exact: true,
  });
  await expect(trade).toHaveAttribute("aria-description", ru("Required"));
  const submit = dialog.locator('button[type="submit"]');
  await submit.click();
  await expect(trade).toBeFocused();
  await trade.selectOption(ru("Welder"));
  await dialog.getByLabel(ru("Worker email for sign-in")).fill(`welder-${Date.now()}@example.com`);
  const phone = dialog.getByLabel(ru("Phone number"), { exact: true });
  await expect(phone).toHaveAttribute("aria-description", ru("Optional"));
  await phone.fill("123");
  await submit.click();
  await expect(dialog.getByRole("alert")).toContainText("+77012345678");
  await phone.fill("");
  await submit.click();
  await expect(dialog.getByRole("heading", { name: ru("Worker account created") })).toBeVisible();
  await dialog.getByRole("button", { name: ru("Done") }).click();
  await expect(dialog).not.toBeVisible();
  const bootstrap = await (await page.request.get("/api/bootstrap")).json();
  const worker = bootstrap.records.find(
    (r: any) => r.kind === "worker" && r.data.name === title,
  );
  expect(worker.data.trade).toBe(ru("Welder"));
  expect(worker.data.phone).toBe("");
});

test("browser compresses a large site photo, stores it within 1.5 MB and opens the saved image", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("/#/photos", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: ru("Upload photo"), exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const raw = (await import("node:crypto")).randomBytes(2300 * 2300 * 3);
  const image = await sharp(raw, {
    raw: { width: 2300, height: 2300, channels: 3 },
  })
    .png()
    .toBuffer();
  expect(image.length).toBeGreaterThan(12_000_000);
  const title = "Compressed evidence " + Date.now();
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: "large.png", mimeType: "image/png", buffer: image });
  await dialog
    .getByLabel(ru("Caption / work type"), { exact: true })
    .fill(title);
  await dialog.locator("summary").click();
  const preview = dialog.getByAltText(ru("Photo preview"));
  await expect(preview).toBeVisible();
  expect(
    await preview.evaluate((element: HTMLImageElement) => element.naturalWidth),
  ).toBeGreaterThan(0);
  const uploaded = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/records/photo") &&
      response.request().method() === "POST",
  );
  await dialog
    .getByRole("button", { name: ru("Upload photo"), exact: true })
    .click();
  expect((await uploaded).ok()).toBeTruthy();
  await expect(dialog).not.toBeVisible();
  const bootstrap = await (await page.request.get("/api/bootstrap")).json();
  const photo = bootstrap.records.find((r: any) => r.data.caption === title);
  expect(photo.data.size).toBeLessThanOrEqual(1_500_000);
  const card = page.locator(".photo-card").filter({ hasText: title });
  await card.click();
  const savedImage = page.getByRole("dialog").getByAltText(title);
  await expect(savedImage).toBeVisible();
  await expect
    .poll(() =>
      savedImage.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByLabel(ru("Close dialog")).click();
});
