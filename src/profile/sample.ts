import { setTimeout } from "node:timers/promises";
import puppeteer from "puppeteer";
import type { Metric } from "../metrics.js";
import type { Scenario } from "./scenarios.js";

export async function sample(
  scenario: Scenario,
  directory?: string,
): Promise<Record<Metric, number>> {
  const browser = await puppeteer.launch({
    browser: "chrome",
    pipe: true,
    enableExtensions: true,
    args: ["--window-size=800,600"],
  });
  try {
    const id = directory
      ? await browser.installExtension(directory)
      : undefined;
    const url =
      scenario.url ??
      new URL(scenario.extensionPage!, `chrome-extension://${id}/`).href;
    const { readySelector } = scenario;
    await setTimeout(3000);
    const warmup = await browser.newPage();
    await warmup.goto(url, { waitUntil: "networkidle0" });
    if (readySelector)
      await warmup.waitForSelector(readySelector, { visible: true });
    await warmup.close();
    const page = await browser.newPage();
    await page.bringToFront();
    const response = await page.goto(url, { waitUntil: "networkidle0" });
    if (response && !response.ok())
      throw new Error(`${url}: HTTP ${response.status()}`);
    if (readySelector)
      await page.waitForSelector(readySelector, { visible: true });
    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming;
      return {
        pageLoadDuration: nav.duration,
        subResourcesDuration: nav.loadEventEnd - nav.domContentLoadedEventEnd,
      };
    });
    const {
      TaskDuration,
      LayoutDuration,
      RecalcStyleDuration,
      ScriptDuration,
      JSHeapUsedSize,
    } = await page.metrics();
    return {
      ...timing,
      taskDuration: TaskDuration! * 1000,
      layoutDuration: LayoutDuration! * 1000,
      recalcStyleDuration: RecalcStyleDuration! * 1000,
      scriptDuration: ScriptDuration! * 1000,
      jsHeapUsedSize: JSHeapUsedSize! / 1e6,
    };
  } finally {
    await browser.close();
  }
}
