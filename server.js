import path from "node:path";

import compression from "compression";
import express from "express";
import morgan from "morgan";

process.env.NODE_ENV ??= "production";

const { createRequestHandler } = await import("@react-router/express");
const build = await import("./build/server/index.js");
const assetsDirectory = path.resolve(build.assetsBuildDirectory);
let publicPath;
try {
  publicPath = new URL(build.publicPath).pathname;
} catch {
  publicPath = build.publicPath;
}
if (!publicPath.startsWith("/")) publicPath = `/${publicPath}`;

const app = express();
app.set("trust proxy", 1);
app.use(compression());

// http://expressjs.com/en/advanced/best-practice-security.html#at-a-minimum-disable-x-powered-by-header
app.disable("x-powered-by");

app.get(`${publicPath}/internal/isAlive`, (_, res) => res.sendStatus(200));
app.get(`${publicPath}/internal/isReady`, (_, res) => res.sendStatus(200));

app.use(
  path.posix.join(publicPath, "assets"),
  express.static(path.join(assetsDirectory, "assets"), { immutable: true, maxAge: "1y" }),
);
app.use(publicPath, express.static(assetsDirectory));
app.use(express.static("public", { maxAge: "1h" }));
app.use("/.well-known", express.static(path.join(assetsDirectory, ".well-known")));
app.use(morgan("tiny"));
app.all("/{*splat}", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const port = Number(process.env.PORT ?? 3000);
const server = process.env.HOST
  ? app.listen(port, process.env.HOST, () =>
      console.log(`Listening on ${process.env.HOST}:${port}`),
    )
  : app.listen(port, () => console.log(`Listening on port ${port}`));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => server.close());
}
