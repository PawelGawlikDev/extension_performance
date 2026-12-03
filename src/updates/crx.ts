// Adapted from extension-update-testing-tool, Copyright 2023 Google LLC.
// Licensed under Apache-2.0; see licenses/extension-update-testing-tool.txt.
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  createSign,
  generateKeyPairSync,
  type KeyObject,
} from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { PbfWriter } from "pbf";

export function signingKey(persist: boolean) {
  if (persist && existsSync("key.pem"))
    return createPrivateKey(readFileSync("key.pem"));
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  if (persist)
    writeFileSync(
      "key.pem",
      privateKey.export({ format: "pem", type: "pkcs8" }),
      { mode: 0o600, flag: "wx" },
    );
  return privateKey;
}

function uint32(value: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}

export function signArchive(zip: Buffer, key: KeyObject) {
  const publicKey = createPublicKey(key).export({
    type: "spki",
    format: "der",
  });
  const digest = createHash("sha256")
    .update(publicKey)
    .digest()
    .subarray(0, 16);
  const id = digest
    .toString("hex")
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
  const signedData = new PbfWriter();
  signedData.writeBytesField(1, digest);
  const data = signedData.finish();
  const signer = createSign("sha256");
  signer
    .update("CRX3 SignedData\0")
    .update(uint32(data.length))
    .update(data)
    .update(zip);
  const proof = new PbfWriter();
  proof.writeBytesField(1, publicKey);
  proof.writeBytesField(2, signer.sign(key));
  const header = new PbfWriter();
  header.writeBytesField(2, proof.finish());
  header.writeBytesField(10000, data);
  const bytes = header.finish();
  return {
    id,
    packed: Buffer.concat([
      Buffer.from("Cr24"),
      uint32(3),
      uint32(bytes.length),
      bytes,
      zip,
    ]),
  };
}
