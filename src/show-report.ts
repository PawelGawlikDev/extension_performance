import { once } from "node:events";
import { readdir, stat } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import express from "express";
import open from "open";

async function findReport(input: string) {
  const path = resolve(input);
  const info = await stat(path);
  if (info.isFile() && extname(path).toLowerCase() === ".html") return path;
  if (!info.isDirectory())
    throw new Error(`Expected an HTML report or reports directory: ${path}`);
  const entries = await readdir(path, { withFileTypes: true });
  const files = await Promise.all(
    entries
      .filter(
        (entry) =>
          entry.isFile() && extname(entry.name).toLowerCase() === ".html",
      )
      .map(async (entry) => {
        const file = join(path, entry.name);
        return { file, modified: (await stat(file)).mtimeMs };
      }),
  );
  files.sort((a, b) => b.modified - a.modified || b.file.localeCompare(a.file));
  if (!files.length)
    throw new Error(
      `No HTML reports in ${path}. Run profile or check-update first.`,
    );
  return files[0].file;
}

export async function serveReport(input: string, port: number) {
  const file = await findReport(input);
  const app = express();
  app.get("/", (_, res) => res.sendFile(file));
  const server = app.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    file,
    server,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
  };
}

export async function showReport(args: string[]) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      port: { type: "string", default: "9323" },
      "no-open": { type: "boolean" },
    },
  });
  if (positionals.length > 1)
    throw new Error("Specify one report file or directory.");
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error("Invalid report server port.");
  const { file, url } = await serveReport(
    positionals[0] ?? (process.env.REPORT_DIR || "reports"),
    port,
  );
  console.log(`Serving ${file}\n${url} (Ctrl+C to stop)`);
  if (!values["no-open"] && !process.env.CI) {
    try {
      await open(url);
    } catch {
      console.warn(`Open ${url} in your browser.`);
    }
  }
}
