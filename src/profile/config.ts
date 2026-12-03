import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseScenarios, type Scenario } from "./scenarios.js";

export const configName = "extension-test.config.json";

interface ProfileConfig {
  builds?: string[];
  pages?: Scenario[];
  iterations?: number;
}

export async function readProfileConfig(
  file?: string,
): Promise<ProfileConfig & { directory: string }> {
  const path = resolve(file ?? configName);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (
      file === undefined &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    )
      return { directory: dirname(path) };
    throw error;
  }
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error(`Expected a configuration object in ${path}`);
  const config: ProfileConfig = {};
  for (const key of Object.keys(data)) {
    if (!["builds", "iterations", "pages"].includes(key))
      throw new Error(`Unknown profile configuration field: ${key}`);
  }
  if (data.builds !== undefined) {
    if (
      !Array.isArray(data.builds) ||
      !data.builds.length ||
      !data.builds.every((p: unknown) => typeof p === "string" && p.trim())
    )
      throw new Error("config.builds must be a non-empty array of paths.");
    config.builds = data.builds;
  }
  if (data.iterations !== undefined) {
    if (!Number.isSafeInteger(data.iterations) || data.iterations < 1)
      throw new Error("config.iterations must be a positive integer.");
    config.iterations = data.iterations;
  }
  if (data.pages !== undefined) config.pages = parseScenarios(data.pages);
  return { ...config, directory: dirname(path) };
}

export async function initProfileConfig(
  build: string,
  directory = process.cwd(),
) {
  const manifest = JSON.parse(
    await readFile(resolve(directory, build, "manifest.json"), "utf8"),
  );
  const popup =
    manifest.action?.default_popup ??
    manifest.browser_action?.default_popup ??
    manifest.page_action?.default_popup;
  const options = manifest.options_ui?.page ?? manifest.options_page;
  const pages: Scenario[] = [];
  if (popup)
    pages.push({
      testTitle: "Open popup",
      extensionPage: popup.replace(/^\/+/, ""),
    });
  if (options)
    pages.push({
      testTitle: "Open options",
      extensionPage: options.replace(/^\/+/, ""),
    });
  if (!pages.length)
    pages.push({ testTitle: "Load example page", url: "https://example.com/" });
  const config = {
    builds: [build],
    iterations: 3,
    pages: parseScenarios(pages),
  };
  await writeFile(
    join(directory, configName),
    JSON.stringify(config, null, 2) + "\n",
    { flag: "wx" },
  );
}
