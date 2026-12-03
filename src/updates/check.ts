import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import AdmZip from "adm-zip";
import { writeReport, escapeHtml } from "../report.js";
import { startServer } from "./server.js";
import { verifiedArchive } from "./verify.js";

export async function checkUpdate(paths: string[]) {
  if (paths.length !== 2)
    throw new Error(
      "Usage: extension-testing-tools check-update <old directory or zip> <new directory or zip>",
    );
  const server = await startServer(0);
  const origin = `http://127.0.0.1:${server.port}`;
  const releases: { path: string; version: string; id: string }[] = [];
  try {
    for (const path of paths) {
      let bytes: Buffer;
      if ((await stat(path)).isDirectory()) {
        const zip = new AdmZip();
        await zip.addLocalFolderPromise(path, {});
        bytes = await zip.toBufferPromise();
      } else {
        bytes = await readFile(path);
      }
      const expected = JSON.parse(
        new AdmZip(bytes).readAsText("manifest.json"),
      );
      const upload = await fetch(`${origin}/upload/zip`, {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: new Uint8Array(bytes),
      });
      const metadata = await upload.json();
      assert(upload.ok && metadata.success, metadata.message);
      const { id, version } = metadata;
      assert.equal(version, expected.version);
      assert.match(id, /^[a-p]{32}$/);
      if (releases.length) assert.equal(id, releases[0].id);
      const xml = await (await fetch(`${origin}/updates.xml`)).text();
      assert(
        xml.includes(`appid="${id}"`) &&
          xml.includes(`version="${version}"`) &&
          xml.includes(`codebase="${origin}/extension.crx"`),
        "Unexpected update feed",
      );
      const packed = Buffer.from(
        await (await fetch(`${origin}/extension.crx`)).arrayBuffer(),
      );
      const archive = new AdmZip(verifiedArchive(packed, id));
      assert.deepEqual(JSON.parse(archive.readAsText("manifest.json")), {
        ...expected,
        update_url: `${origin}/updates.xml`,
      });
      releases.push({ path, version, id });
    }
    await writeReport(
      "extension_update",
      "Extension update feed check",
      `<p>Passed: both releases served as CRX3 with the same extension ID.</p><ol>${releases.map((r) => `<li>${escapeHtml(r.path)}: ${r.version} (${r.id})</li>`).join("")}</ol>`,
      releases,
    );
  } finally {
    await server.stop();
  }
}
