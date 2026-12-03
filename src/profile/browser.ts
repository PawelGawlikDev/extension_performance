import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import puppeteer from "puppeteer";
import { getConfiguration } from "puppeteer/internal/getConfiguration.js";

export function ensureChrome() {
  const path = puppeteer.executablePath({ browser: "chrome" });
  if (existsSync(path)) return;
  const config = getConfiguration();
  if (config.executablePath)
    throw new Error(`Configured Chrome executable not found: ${path}`);
  if (config.skipDownload || config.chrome?.skipDownload)
    throw new Error(
      `Chrome not found at ${path} and Puppeteer downloads are disabled.`,
    );

  // Use the installer belonging to our dependency, including in non-hoisted installs.
  const require = createRequire(import.meta.url);
  const manifest = require.resolve("puppeteer/package.json");
  const { bin } = require(manifest);
  const cli = resolve(
    dirname(manifest),
    typeof bin === "string" ? bin : bin.puppeteer,
  );
  console.log("Downloading Chrome for Testing for the first profile run…");
  execFileSync(process.execPath, [cli, "browsers", "install", "chrome"], {
    stdio: "inherit",
  });
}
