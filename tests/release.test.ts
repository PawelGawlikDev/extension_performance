import { expect, test } from "bun:test";
import AdmZip from "adm-zip";
import { signingKey } from "../src/updates/crx";
import { prepareRelease } from "../src/updates/release";
import { verifiedArchive } from "../src/updates/verify";

const key = signingKey(false);
const origin = "http://localhost:8080";

function build(version: string) {
  const zip = new AdmZip();
  zip.addFile(
    "manifest.json",
    Buffer.from(
      JSON.stringify({ manifest_version: 3, name: "Fixture", version }),
    ),
  );
  zip.addFile("popup.html", Buffer.from("<main>Popup</main>"));
  return zip.toBuffer();
}

test("a numerically newer release retains the signing ID and points to the local feed", () => {
  const first = prepareRelease(build("1.9"), origin, key);
  const next = prepareRelease(build("1.10"), origin, key, first.version);
  expect(next.id).toBe(first.id);
  const archive = new AdmZip(verifiedArchive(next.packed, first.id));
  expect(JSON.parse(archive.readAsText("manifest.json"))).toEqual({
    manifest_version: 3,
    name: "Fixture",
    version: "1.10",
    update_url: `${origin}/updates.xml`,
  });
  expect(archive.readAsText("popup.html")).toBe("<main>Popup</main>");
  const altered = Buffer.from(next.packed);
  altered[altered.length - 1] ^= 1;
  expect(() => verifiedArchive(altered, first.id)).toThrow(
    "Invalid CRX signature",
  );
});

test("rejects downgrades and equivalent versions including trailing zeros", () => {
  for (const version of ["1.9", "1.10", "1.10.0.0"])
    expect(() => prepareRelease(build(version), origin, key, "1.10")).toThrow(
      "increase",
    );
});

test("rejects invalid Chrome manifest versions even for the first upload", () => {
  for (const version of ["0.0", "01", "65536", "1.2.3.4.5", "1.1-beta"])
    expect(() => prepareRelease(build(version), origin, key)).toThrow(
      "Invalid Chrome manifest version",
    );
});
