import { access, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import AdmZip from "adm-zip";
import { averageMetrics } from "./metrics.js";
import { sample } from "./profile/sample.js";
import { ensureChrome } from "./profile/browser.js";
import { readProfileConfig } from "./profile/config.js";
import { parseScenarios, selectBaseline } from "./profile/scenarios.js";
import { writeProfile, type PageResult } from "./report.js";

export async function profile(args: string[]) {
  const { values, positionals: paths } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      config: { type: "string" },
      pages: { type: "string" },
      iterations: { type: "string" },
    },
  });
  const config = await readProfileConfig(values.config);
  const names = (process.env.EXT_NAMES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const extensions = paths.length
    ? paths.map((path) => [path, resolve(path)] as const)
    : names.length
      ? names.map((name) => [name, resolve("extensions", name)] as const)
      : (config.builds ?? []).map(
          (path) => [path, resolve(config.directory, path)] as const,
        );
  if (!extensions.length)
    throw new Error("Pass a build directory or ZIP, or set EXT_NAMES.");
  const pagesFile = values.pages ?? process.env.TEST_PAGES_PATH;
  const pages = parseScenarios(
    pagesFile
      ? JSON.parse(await readFile(pagesFile, "utf8"))
      : (config.pages ?? [
          { testTitle: "Load Example Page", url: "https://example.com/" },
        ]),
  );
  const baseline = selectBaseline(
    pages,
    extensions.map(([label]) => label),
    process.env.BASE_EXT,
  );
  const iterations = Number(
    values.iterations ?? (process.env.ITERATIONS || config.iterations || 10),
  );
  if (!Number.isSafeInteger(iterations) || iterations < 1)
    throw new Error("ITERATIONS must be a positive integer.");
  const configurations = new Map<string, string | undefined>([
    ["no ext", undefined],
  ]);
  const temporary = [];
  try {
    for (const [label, source] of extensions) {
      if (configurations.has(label))
        throw new Error("Extension labels must be unique.");
      let directory = source;
      if (!(await stat(source)).isDirectory()) {
        directory = await mkdtemp(join(tmpdir(), "extension-profile-"));
        temporary.push(directory);
        new AdmZip(source).extractAllTo(directory);
      }
      await access(join(directory, "manifest.json"));
      configurations.set(label, directory);
    }
    ensureChrome();
    const results: PageResult[] = [];
    for (const scenario of pages) {
      const { testTitle } = scenario;
      const rows: PageResult["rows"] = [];
      for (const [label, directory] of configurations) {
        if (!directory && scenario.extensionPage) continue;
        console.log(`${testTitle}: ${label} (${iterations} iterations)`);
        const samples = [];
        for (let i = 0; i < iterations; i++)
          samples.push(await sample(scenario, directory));
        rows.push({ label, average: averageMetrics(samples) });
      }
      results.push({
        testTitle,
        url: scenario.url ?? scenario.extensionPage!,
        rows,
      });
    }
    await writeProfile(results, baseline, iterations);
  } finally {
    await Promise.all(
      temporary.map((dir) => rm(dir, { recursive: true, force: true })),
    );
  }
}
