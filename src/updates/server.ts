import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { type AddressInfo } from "node:net";
import express from "express";
import { signingKey } from "./crx.js";
import { prepareRelease, type Release } from "./release.js";
import { generateMobileConfig } from "./policy.js";

export async function startServer(port: number, persist = false) {
  const key = signingKey(persist);
  let current: Release | undefined;
  const app = express();
  app.use((req, res, next) => {
    const hosts = ["localhost", "127.0.0.1"].map(
      (h) => `${h}:${req.socket.localPort}`,
    );
    if (!hosts.includes(req.headers.host || ""))
      return res.status(403).send("Invalid host");
    next();
  });
  app.use(
    express.static(fileURLToPath(new URL("../../public/", import.meta.url))),
  );
  app.get("/status", (_, res) =>
    res.json(
      current
        ? {
            serving: true,
            id: current.id,
            name: current.name,
            version: current.version,
          }
        : { serving: false },
    ),
  );
  app.post(
    "/upload/zip",
    express.raw({ type: "application/zip", limit: "256mb" }),
    (req, res) => {
      const origin = `http://${req.headers.host}`;
      if (
        !Buffer.isBuffer(req.body) ||
        (req.headers.origin && req.headers.origin !== origin)
      )
        return res
          .status(400)
          .json({ success: false, message: "Expected same-origin ZIP upload" });
      try {
        current = prepareRelease(req.body, origin, key, current?.version);
        const { id, name, version } = current;
        return res.json({ success: true, id, name, version });
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error instanceof Error ? error.message : "Invalid archive",
        });
      }
    },
  );
  app.get(
    ["/extension.crx", "/updates.xml", "/policy.mobileconfig"],
    (req, res) => {
      if (!current) return res.status(404).send("No extension found.");
      const { id, version, packed } = current;
      if (req.path === "/extension.crx")
        return res.type("application/x-chrome-extension").send(packed);
      if (req.path === "/policy.mobileconfig")
        return res
          .attachment("policy.mobileconfig")
          .type("application/xml")
          .send(generateMobileConfig(id, req.socket.localPort!));
      return res
        .type("application/xml")
        .send(
          `<?xml version="1.0"?><gupdate xmlns="http://www.google.com/update2/response" protocol="2.0"><app appid="${id}"><updatecheck codebase="http://${req.headers.host}/extension.crx" version="${version}"/></app></gupdate>`,
        );
    },
  );
  const server = app.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    port: (server.address() as AddressInfo).port,
    stop: () => server[Symbol.asyncDispose](),
  };
}
