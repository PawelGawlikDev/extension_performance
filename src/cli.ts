#!/usr/bin/env node
import { existsSync } from "node:fs";
import { buildBaseline } from "./baseline.js";
import { configName, initProfileConfig } from "./profile/config.js";
import { checkUpdate } from "./updates/check.js";
import { startServer } from "./updates/server.js";

const help = `Usage: extension-testing-tools <command> [options]

  init BUILD_DIR                                     Create a profile config from a manifest
  profile [--config FILE] [--pages FILE] [--iterations N] [BUILD...]
                                                     Profile directories or ZIPs
  check-update PREVIOUS CURRENT                      Verify signed update delivery
  serve                                             Open a local update server
  show-report [FILE_OR_DIR] [--port N] [--no-open]    Open a saved HTML report
  baseline --ref REV --output DIR --dest NEW_DIR [--build "COMMAND"]
                                                    Build a Git tag, SHA, or HEAD^

Page files contain [{ "testTitle": "...", "url": "https://..." }] or
[{ "testTitle": "...", "extensionPage": "popup.html", "readySelector": "main" }].
Both build types require manifest.json at the root. Reports default to ./reports.`;

const [command, ...args] = process.argv.slice(2);
try {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (
    !command ||
    [command, ...args].some((arg) => arg === "--help" || arg === "-h")
  )
    console.log(help);
  else if (command === "profile") {
    const { profile } = await import("./profile.js");
    await profile(args);
  } else if (command === "init") {
    if (args.length !== 1)
      throw new Error("Usage: extension-testing-tools init BUILD_DIR");
    await initProfileConfig(args[0]);
    console.log(
      `Created ${configName}. Edit the pages, then run extension-testing-tools profile.`,
    );
  } else if (command === "baseline") await buildBaseline(args);
  else if (command === "check-update") await checkUpdate(args);
  else if (command === "show-report") {
    const { showReport } = await import("./show-report.js");
    await showReport(args);
  } else if (command === "serve" && !args.length) {
    const server = await startServer(
      Number(process.env.PORT || 8080),
      process.env.WRITE_KEY === "1",
    );
    console.log(`Listening at http://localhost:${server.port}`);
  } else throw new Error(`Unknown command or arguments.\n${help}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
