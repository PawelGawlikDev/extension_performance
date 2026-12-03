import { expect, test } from "bun:test";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveReport } from "../src/show-report";

test("viewer serves the newest HTML or the selected file without exposing sibling files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "report-viewer-"));
  try {
    await expect(serveReport(dir, 0)).rejects.toThrow("No HTML reports");
    const old = join(dir, "previous report.html");
    await writeFile(old, "older");
    await utimes(old, 1, 1);
    await writeFile(join(dir, "update.html"), "newer");
    await writeFile(join(dir, "update.json"), "{}");
    for (const [input, expected] of [
      [dir, "newer"],
      [old, "older"],
    ]) {
      const { server, url } = await serveReport(input, 0);
      try {
        expect(await (await fetch(url)).text()).toBe(expected);
        expect((await fetch(new URL("update.json", url))).status).toBe(404);
      } finally {
        await server[Symbol.asyncDispose]();
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
