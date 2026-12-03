import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { metrics, metricKeys, type Metric } from "./metrics.js";

export interface PageResult {
  testTitle: string;
  url: string;
  rows: { label: string; average: Record<Metric, number> }[];
}

export function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function writeReport(
  prefix: string,
  title: string,
  body: string,
  data: unknown,
) {
  const dir = process.env.REPORT_DIR || "reports";
  await mkdir(dir, { recursive: true });
  const timestamp = new Date().toISOString();
  const path = join(
    dir,
    `${basename(prefix)}_${timestamp.replaceAll(":", "-")}`,
  );
  const html = `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font:16px system-ui;margin:2em}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.5em}small{display:block;color:#444}.high{background:#ffcbde}</style>
<h1>${escapeHtml(title)}</h1><p>${timestamp}</p>${body}`;
  await Promise.all([
    writeFile(`${path}.html`, html),
    writeFile(`${path}.json`, JSON.stringify({ timestamp, data }, null, 2)),
  ]);
  console.log(`Reports: ${path}.{html,json}`);
  console.log(
    `View report: extension-testing-tools show-report ${JSON.stringify(`${path}.html`)}`,
  );
}

export async function writeProfile(
  pages: PageResult[],
  baseline: string,
  iterations: number,
) {
  const sections = pages.map(({ testTitle, url, rows }) => {
    const base = rows.find((row) => row.label === baseline)!.average;
    const headers = metricKeys
      .map(
        (key) =>
          `<th title="${metrics[key].description}">${metrics[key].label} (${metrics[key].unit})</th>`,
      )
      .join("");
    const values = rows
      .map(({ label, average }) => {
        const cells = metricKeys
          .map((key) => {
            const change = base[key]
              ? (average[key] / base[key] - 1) * 100
              : null;
            const delta =
              change === null
                ? "n/a"
                : `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
            return `<td class="${change !== null && change > 30 ? "high" : ""}">${average[key].toFixed(4)}<small>${delta}</small></td>`;
          })
          .join("");
        return `<tr><th>${escapeHtml(label)}</th>${cells}</tr>`;
      })
      .join("");
    const charts = (
      ["taskDuration", "pageLoadDuration", "jsHeapUsedSize"] as const
    )
      .map((key) => {
        const max = Math.max(
          ...rows.map((row) => row.average[key]),
          Number.EPSILON,
        );
        return `<h3>${metrics[key].label} (${metrics[key].unit})</h3>${rows.map((row) => `<div>${escapeHtml(row.label)} <meter max="${max}" value="${row.average[key]}"></meter> ${row.average[key].toFixed(2)}</div>`).join("")}`;
      })
      .join("");
    return `<h2>${escapeHtml(testTitle)}</h2><p>${escapeHtml(url)}</p><table><tr><th>Configuration</th>${headers}</tr>${values}</table>${charts}`;
  });
  await writeReport(
    process.env.FILENAME || "extension_performance_test_report",
    process.env.HEADER || "Extension profiling results",
    `<p>Mean of ${iterations} iteration(s); change relative to ${escapeHtml(baseline)}. Increases above 30% are highlighted.</p>${sections.join("")}`,
    { baseline, iterations, pages },
  );
}
