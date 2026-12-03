import assert from "node:assert/strict";
import { createHash, createPublicKey, createVerify } from "node:crypto";
import { PbfReader } from "pbf";

// The CRX3 messages used here contain only length-delimited byte fields.
function fields(bytes: Uint8Array) {
  return new PbfReader(bytes).readFields((tag, fields, reader) => {
    fields.set(tag, Buffer.from(reader.readBytes()));
  }, new Map<number, Buffer>());
}

export function verifiedArchive(packed: Buffer, expectedId: string) {
  assert.equal(packed.toString("ascii", 0, 4), "Cr24");
  assert.equal(packed.readUInt32LE(4), 3);
  const zipOffset = 12 + packed.readUInt32LE(8);
  const header = fields(packed.subarray(12, zipOffset));
  const signedData = header.get(10000);
  const rsa = header.get(2);
  assert(rsa && signedData, "Missing signed CRX header");
  const proof = fields(rsa);
  const spki = proof.get(1);
  const signature = proof.get(2);
  assert(spki && signature, "Missing RSA key or signature");
  const digest = createHash("sha256").update(spki).digest().subarray(0, 16);
  assert.deepEqual(fields(signedData).get(1), digest);
  const idHex = [...expectedId]
    .map((c) => (c.charCodeAt(0) - 97).toString(16))
    .join("");
  assert.equal(digest.toString("hex"), idHex);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(signedData.length);
  const zip = packed.subarray(zipOffset);
  const verifier = createVerify("sha256");
  verifier
    .update("CRX3 SignedData\0")
    .update(length)
    .update(signedData)
    .update(zip);
  assert(
    verifier.verify(
      createPublicKey({ key: spki, type: "spki", format: "der" }),
      signature,
    ),
    "Invalid CRX signature",
  );
  return zip;
}
