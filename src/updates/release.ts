import type { KeyObject } from "node:crypto";
import AdmZip from "adm-zip";
import { signArchive } from "./crx.js";

function versionNumber(version: string) {
  const parts = version.split(".").map(Number);
  if (
    !/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/.test(version) ||
    !parts.some(Boolean) ||
    parts.some((n) => n > 65535)
  )
    throw new Error("Invalid Chrome manifest version.");
  // Four 16-bit components, with missing trailing components treated as zero.
  return Array.from({ length: 4 }, (_, i) => BigInt(parts[i] || 0)).reduce(
    (n, part) => n * 65536n + part,
    0n,
  );
}

export interface Release {
  id: string;
  name: string;
  version: string;
  packed: Buffer;
}

export function prepareRelease(
  bytes: Buffer,
  origin: string,
  key: KeyObject,
  previousVersion?: string,
): Release {
  const zip = new AdmZip(bytes);
  const manifest = JSON.parse(zip.readAsText("manifest.json"));
  const { name, version } = manifest;
  if (typeof name !== "string" || !name || typeof version !== "string")
    throw new Error("Manifest needs name and version.");
  const next = versionNumber(version);
  if (previousVersion !== undefined && next <= versionNumber(previousVersion))
    throw new Error("Please increase the version field in the manifest.");
  manifest.update_url = `${origin}/updates.xml`;
  zip.updateFile("manifest.json", Buffer.from(JSON.stringify(manifest)));
  return { ...signArchive(zip.toBuffer(), key), name, version };
}
