import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { formatDate, formatTime, translate } from "../shared/messages.ts";

export async function exportProductionJournal(res, format, reports, company, projectName, language = "ru") {
  const t = (key) => translate(language, key);
  const headings = ["Date", "No.", "Work description and conditions", "Unit of measure", "Completed quantity", "Crew and foreman", "Materials and quality", "Supervising technical staff", "Inspection remarks"].map(t);
  const rows = reports
    .sort((a, b) => a.data.date.localeCompare(b.data.date))
    .map((report, index) => {
      const journal = report.data.journal || {};
      return [
        formatDate(report.data.date, language, "numeric"),
        index + 1,
        journal.description || report.data.completed,
        journal.unit || "",
        journal.quantity ?? "",
        journal.crew || report.data.signature || "",
        journal.materials || report.data.materials || "",
        journal.supervisor || "",
        journal.inspection_notes || "",
      ];
    });
  res.set("Content-Language", language);
  res.attachment(`siteflow-journal-${new Date().toISOString().slice(0, 10)}.${format}`);
  if (format === "xlsx") {
    res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const book = new ExcelJS.Workbook();
    book.creator = company.name;
    const sheet = book.addWorksheet(t("Production journal"), {
      pageSetup: { paperSize: 8, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:4" },
    });
    sheet.columns = [16, 7, 60, 14, 16, 30, 30, 27, 28].map((width) => ({ width }));
    sheet.mergeCells("A1:I1");
    sheet.getCell("A1").value = company.name;
    sheet.mergeCells("A2:I2");
    sheet.getCell("A2").value = `${t("Production journal")} · ${projectName}`;
    sheet.getRow(3).values = headings;
    sheet.getRow(3).height = 42;
    sheet.getRow(3).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 9 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B3933" } };
    });
    sheet.getRow(1).font = { bold: true, name: "Arial", size: 16, color: { argb: "FF1B3933" } };
    sheet.getRow(2).font = { name: "Arial", size: 11 };
    rows.forEach((values) => {
      const row = sheet.addRow(values);
      row.height = Math.min(240, Math.max(35, Math.ceil(String(values[2]).length / 65) * 16 + 18));
      row.eachCell((cell) => {
        cell.alignment = { vertical: "top", wrapText: true };
        cell.border = { bottom: { style: "hair", color: { argb: "FFD9E2DE" } } };
      });
    });
    sheet.views = [{ state: "frozen", ySplit: 3 }];
    sheet.autoFilter = { from: "A3", to: `I${Math.max(3, rows.length + 3)}` };
    await book.xlsx.write(res);
    res.end();
    return;
  }
  res.type("application/pdf");
  const doc = new PDFDocument({ size: "A3", layout: "landscape", margin: 40, bufferPages: true });
  const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(existsSync);
  if (font) doc.font(font);
  doc.pipe(res);
  const widths = [80, 30, 275, 55, 65, 150, 160, 150, 130];
  const x0 = 47;
  const pageBottom = doc.page.height - 58;
  let y = 47;
  const header = () => {
    y = 47;
    doc.rect(x0, y, widths.reduce((sum, width) => sum + width, 0), 4).fill(company.color);
    y += 16;
    doc.fontSize(15).fillColor("#172b25").text(company.name, x0, y, { lineBreak: false });
    y += 24;
    doc.fontSize(11).text(`${t("Production journal")} · ${projectName}`, x0, y, { lineBreak: false });
    y += 29;
    let x = x0;
    headings.forEach((heading, index) => {
      doc.rect(x, y, widths[index], 48).fill("#1b3933");
      doc.fontSize(8).fillColor("#ffffff").text(heading, x + 4, y + 5, { width: widths[index] - 8, height: 40, ellipsis: true });
      x += widths[index];
    });
    y += 48;
  };
  header();
  if (!rows.length) doc.fontSize(10).fillColor("#67756f").text(t("No approved journal entries yet."), x0, y + 20);
  for (const row of rows) {
    const parts = row.map((value, index) => {
      const content = String(value ?? "") || "—";
      const size = Math.max(24, Math.floor(widths[index] / 5.2) * 6);
      return content.match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) || ["—"];
    });
    const segments = Math.max(...parts.map((part) => part.length));
    for (let part = 0; part < segments; part++) {
      const cells = parts.map((chunks) => chunks[part] || "");
      const height = Math.max(34, ...cells.map((cell, index) => doc.fontSize(8).heightOfString(cell, { width: widths[index] - 8 }) + 12));
      if (y + height > pageBottom) {
        doc.addPage();
        header();
      }
      let x = x0;
      cells.forEach((cell, index) => {
        doc.rect(x, y, widths[index], height).fill(part % 2 ? "#ffffff" : "#f6f8f7");
        doc.rect(x, y, widths[index], height).lineWidth(0.25).stroke("#ccd6d1");
        doc.fontSize(8).fillColor("#172b25").text(cell, x + 4, y + 6, { width: widths[index] - 8, height: height - 10 });
        x += widths[index];
      });
      y += height;
    }
  }
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index++) {
    doc.switchToPage(index);
    doc.fontSize(8).fillColor("#67756f").text(`Siteflow · ${index + 1} / ${range.count}`, x0, doc.page.height - 38, { lineBreak: false });
  }
  doc.end();
}

export async function exportRecords(
  res,
  format,
  kind,
  records,
  company,
  all,
  language = "ru",
  readPhoto = async (photo) => ({
    bytes: Buffer.from(photo.original, "base64"),
  }),
) {
  const photoBytes = new Map();
  if (format === "pdf" && kind === "report") {
    const ids = new Set(records.map((record) => record.id));
    for (const photo of all.filter(
      (p) =>
        p.kind === "photo" &&
        ids.has(p.data.report_id) &&
        (p.data.original || p.data.storage),
    )) {
      const image = await readPhoto(photo.data);
      photoBytes.set(photo.id, image.bytes);
    }
  }
  const t = (key, params) => translate(language, key, params);
  res.set("Content-Language", language);
  const projects = Object.fromEntries(
    all.filter((r) => r.kind === "project").map((r) => [r.id, r.data.name]),
  );
  const lookup = (id) => all.find((r) => r.id === id)?.data.name || id;
  const fields = {
    project: ["name", "location", "manager", "progress", "planned", "end_date"],
    report: [
      "date",
      "title",
      "zone",
      "completed",
      "workers",
      "equipment",
      "materials",
      "problems",
      "weather",
      "signature",
      "approved_by",
      "approved_at",
      "raw_text",
    ],
    request: [
      "title",
      "category",
      "priority",
      "quantity",
      "unit",
      "deadline",
      "responsible",
      "description",
    ],
    attendance: ["worker_id", "check_in", "check_out"],
    equipmentSession: [
      "equipment_id",
      "check_in",
      "check_out",
      "state",
      "working_hours",
      "idle_hours",
    ],
    equipmentLog: [
      "equipment_id",
      "date",
      "working_hours",
      "idle_hours",
      "reason",
      "signature",
    ],
  }[kind];
  const label = (s) =>
    t(
      s
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replaceAll("_", " ")
        .replace(/^./, (c) => c.toUpperCase()),
    );
  const value = (r, k) =>
    r.kind === "equipmentSession" && ["working_hours", "idle_hours"].includes(k)
      ? Math.round(
          ((r.data[
            k === "working_hours" ? "working_seconds" : "idle_seconds"
          ] || 0) +
            (r.status === "on_site" &&
            r.data.state === (k === "working_hours" ? "working" : "paused")
              ? Math.max(
                  0,
                  (Date.now() -
                    Date.parse(r.data.state_since || r.data.check_in)) /
                    1000,
                )
              : 0)) /
            36,
        ) / 100
      : k === "state"
        ? label(r.data.state || "arrived")
        : k === "project"
          ? projects[r.project_id] || ""
          : k === "status"
            ? label(r.status)
            : ["category", "priority", "stage"].includes(k)
              ? label(r.data[k] || "")
              : k === "unit"
                ? t(r.data[k] || "")
                : ["date", "deadline", "end_date"].includes(k) && r.data[k]
                  ? formatDate(r.data[k], language, "numeric")
                  : ["check_in", "check_out", "approved_at"].includes(k) &&
                      r.data[k]
                    ? formatDate(r.data[k], language, "numeric") +
                      ", " +
                      formatTime(r.data[k])
                    : k.endsWith("_id")
                      ? lookup(r.data[k])
                      : (r.data[k] ?? "");
  const columns = ["project", ...fields, "status"];
  const filename = `siteflow-${kind}-${new Date().toISOString().slice(0, 10)}.${format}`;
  res.attachment(filename);
  if (format === "xlsx") {
    res.type(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const book = new ExcelJS.Workbook();
    book.creator = company.name;
    book.created = new Date();
    const sheet = book.addWorksheet(label(kind), {
      pageSetup: {
        paperSize: 9,
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: "1:1",
        margins: {
          left: 0.3,
          right: 0.3,
          top: 0.65,
          bottom: 0.5,
          header: 0.25,
          footer: 0.25,
        },
      },
    });
    sheet.headerFooter.oddHeader = `&L${company.name.replaceAll("&", "&&")}&R${label(kind)}`;
    sheet.headerFooter.oddFooter = "&LSiteflow · UTC+5&R&P / &N";
    sheet.columns = columns.map((k) => ({
      header: label(k),
      key: k,
      width: k === "completed" || k === "description" ? 55 : 24,
    }));
    records.forEach((r) =>
      sheet.addRow(Object.fromEntries(columns.map((k) => [k, value(r, k)]))),
    );
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1B3933" },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = {
      from: "A1",
      to: { row: Math.max(1, records.length + 1), column: columns.length },
    };
    sheet.eachRow((row, index) => {
      row.font = {
        name: "Arial",
        size: 10,
        ...(index === 1 ? { bold: true, color: { argb: "FFFFFFFF" } } : {}),
      };
      row.height = index === 1 ? 32 : 48;
      if (index > 1 && index % 2 === 0)
        row.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF0F4F3" },
        };
      row.eachCell((cell) => {
        cell.border = {
          bottom: { style: "hair", color: { argb: "FFD9E2DE" } },
        };
      });
      row.alignment = { vertical: "top", wrapText: true };
    });
    // Separate printable record sheets keep long report text readable on A4.
    if (["report", "request"].includes(kind))
      for (const [index, r] of records.entries()) {
        const detail = book.addWorksheet(`${index + 1}`, {
          pageSetup: {
            paperSize: 9,
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            printTitlesRow: "1:3",
          },
        });
        detail.columns = [{ width: 26 }, { width: 85 }];
        detail.addRow([company.name, t("Operational report")]);
        detail.addRow([t("Record reference"), r.id]);
        detail.addRow([
          t("Prepared at"),
          formatDate(new Date(), language, "numeric"),
        ]);
        for (const k of columns) {
          const content = String(value(r, k) ?? "") || "—";
          // Short chunks fit within Excel's maximum printable row height.
          const chunks = content.match(/[\s\S]{1,1200}/g) || ["—"];
          for (const [part, chunk] of chunks.entries()) {
            const row = detail.addRow([part === 0 ? label(k) : "", chunk]);
            row.height = Math.max(
              30,
              Math.min(
                390,
                (Math.ceil(chunk.length / 75) + chunk.split("\n").length) * 16 +
                  10,
              ),
            );
            row.getCell(1).font = { name: "Arial", bold: true, size: 10 };
            row.getCell(2).font = { name: "Arial", size: 10 };
            row.alignment = { vertical: "top", wrapText: true };
          }
        }
        detail.headerFooter.oddFooter = "&LSiteflow&R&P / &N";
      }
    await book.xlsx.write(res);
    res.end();
  } else {
    res.type("application/pdf");
    const doc = new PDFDocument({
      margins: { top: 100, bottom: 65, left: 48, right: 48 },
      size: "A4",
      bufferPages: true,
      info: { Title: label(kind), Author: company.name },
    });
    doc.pipe(res);
    const font = [
      "C:/Windows/Fonts/arial.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ].find(existsSync);
    if (font) doc.font(font);
    const header = () => {
      doc.save();
      doc.rect(48, 35, 499, 4).fill(company.color);
      doc
        .fontSize(15)
        .fillColor("#172b25")
        .text(company.name, 48, 49, { width: 499, height: 22, ellipsis: true });
      doc
        .fontSize(9)
        .fillColor("#67756f")
        .text(
          `${label(kind)} · ${formatDate(new Date(), language, "numeric")} · UTC+5`,
          48,
          76,
          { lineBreak: false },
        );
      doc.restore();
      doc.x = 48;
      doc.y = 110;
    };
    header();
    doc.on("pageAdded", header);
    doc
      .fontSize(10)
      .fillColor("#67756f")
      .text(`${t("Records in scope")}: ${records.length}`)
      .moveDown();
    if (!records.length) doc.text(t("No records in the selected scope."));
    for (const [index, r] of records.entries()) {
      if (index > 0) doc.addPage();
      doc
        .fontSize(16)
        .fillColor("#1b3933")
        .text(
          r.data.title ||
            r.data.name ||
            lookup(r.data.worker_id || r.data.equipment_id) ||
            r.id,
        )
        .moveDown();
      doc
        .fontSize(8)
        .fillColor("#67756f")
        .text(`${t("Record reference")}: ${r.id}`)
        .moveDown();
      const renderFields =
        kind === "report"
          ? [
              "project",
              "date",
              "zone",
              "status",
              "workers",
              "weather",
              "completed",
              "equipment",
              "materials",
              "problems",
              "signature",
              "approved_by",
              "approved_at",
              "raw_text",
            ]
          : columns;
      let section = 0;
      for (const k of renderFields) {
        const narrative =
          [
            "completed",
            "equipment",
            "materials",
            "problems",
            "raw_text",
          ].includes(k) && kind === "report";
        if (doc.y > (narrative ? 670 : 700)) doc.addPage();
        if (narrative) {
          doc.moveDown(0.3);
          const y = doc.y;
          doc.rect(48, y, 499, 21).fill("#edf2f0");
          doc
            .fontSize(10)
            .fillColor("#172b25")
            .text(`${++section}. ${label(k)}`, 56, y + 5, { width: 480 });
          doc.x = 48;
          doc.y = y + 29;
          doc
            .fontSize(10)
            .fillColor("#172b25")
            .text(String(value(r, k)) || "—", { lineGap: 2 })
            .moveDown(0.7);
        } else {
          const y = doc.y;
          doc
            .fontSize(9)
            .fillColor("#67756f")
            .text(label(k), 48, y, { width: 135 });
          doc
            .fontSize(10)
            .fillColor("#172b25")
            .text(String(value(r, k)) || "—", 190, y, {
              width: 357,
              lineGap: 2,
            });
          doc.x = 48;
          doc.moveDown(0.65);
        }
      }
      if (kind === "report") {
        const photos = all.filter(
          (p) =>
            p.kind === "photo" &&
            p.data.report_id === r.id &&
            photoBytes.has(p.id),
        );
        for (const photo of photos) {
          doc.addPage();
          doc.fontSize(12).text(photo.data.caption);
          doc
            .fontSize(9)
            .text(
              `${label(photo.data.stage)} · ${formatDate(photo.created_at, language, "numeric") + ", " + formatTime(photo.created_at)}`,
            );
          const bytes = photoBytes.get(photo.id);
          const { default: sharp } = await import("sharp");
          doc.image(await sharp(bytes).jpeg().toBuffer(), 48, 180, {
            fit: [490, 540],
            align: "center",
          });
        }
      }
    }
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .fillColor("#67756f")
        .text(`Siteflow • ${i + 1} / ${range.count}`, 48, 785, {
          lineBreak: false,
        });
    }
    doc.end();
  }
}
