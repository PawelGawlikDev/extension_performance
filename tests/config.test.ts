import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  configName,
  initProfileConfig,
  readProfileConfig,
} from "../src/profile/config";

test("generates a reusable suite from a built manifest without overwriting edits", async () => {
  const dir = await mkdtemp(join(tmpdir(), "extension-config-"));
  try {
    await mkdir(join(dir, "dist"));
    await writeFile(
      join(dir, "dist/manifest.json"),
      JSON.stringify({
        action: { default_popup: "popup.html" },
        options_ui: { page: "ui/settings.html" },
      }),
    );
    await initProfileConfig("dist", dir);
    const config = await readProfileConfig(join(dir, configName));
    expect(config.directory).toBe(dir);
    expect(config.builds).toEqual(["dist"]);
    expect(config.pages?.map((page) => page.extensionPage)).toEqual([
      "popup.html",
      "ui/settings.html",
    ]);
    await expect(initProfileConfig("dist", dir)).rejects.toThrow("EEXIST");
    await writeFile(join(dir, configName), '{"iterations":0}');
    await expect(readProfileConfig(join(dir, configName))).rejects.toThrow(
      "positive integer",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
