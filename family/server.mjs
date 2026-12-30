import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import { household } from "./household.mjs";
import { accountId } from "../src/family/account.js";
import { serveArt, posters, posterFailure } from "./poster-api.mjs";
import {
  cacheQueries,
  localImage,
  readResult,
  writeResult,
} from "./local-posters.mjs";

const types = {
  ".js": "text/javascript",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".json": "application/json",
};
const root = new URL("../dist/family/", import.meta.url);
export function createFamilyServer({
  home = household(),
  posterAPI,
  loadImage = localImage,
} = {}) {
  return createServer(async (req, res) => {
    const send = (code, value) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(value));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; connect-src 'self'; font-src 'self' data:; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:;",
    );
    const host = req.headers.host,
      port = req.socket.localPort;
    if (host !== "127.0.0.1:" + port && host !== "localhost:" + port)
      return send(403, { error: "请在本机打开帧藏。" });
    const path = req.url.split("?")[0];
    if (req.method === "GET" && path.startsWith("/api/art/"))
      return serveArt(res, path, loadImage);
    if (path.startsWith("/api/")) {
      if (req.method !== "POST") return send(405, {});
      if (
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403, {});
      try {
        const limit = path === "/api/posters" ? 65536 : 2048;
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > limit) return send(413, {});
          chunks.push(chunk);
        }
        const payload = JSON.parse(Buffer.concat(chunks));
        if (path === "/api/posters") {
          posterAPI ??= posters({
            request: cacheQueries(),
            readMatch: readResult,
            saveMatch: writeResult,
          });
          try {
            return send(200, await posterAPI(payload));
          } catch (e) {
            return posterFailure(e, send);
          }
        }
        const id = accountId(payload?.account);
        if (path === "/api/start")
          home.start(id, { force: payload.force === true });
        else if (path === "/api/stop") home.stop(id);
        else if (path !== "/api/status") return send(404, {});
        const status = home.status(id);
        if (!status)
          return send(404, { error: "上次任务已结束，请重新同步。" });
        const { state, account, error, progress } = status;
        return send(
          200,
          state === "done" ? status : { state, account, error, progress },
        );
      } catch (error) {
        return send(400, {
          error: error instanceof SyntaxError ? "请求无效。" : error.message,
        });
      }
    }
    if (!["GET", "HEAD"].includes(req.method)) return send(405, {});
    const name = path === "/" ? "index.html" : path.slice(1);
    if (
      !/^(?:index\.html|art\/icon\.png|catalog\.json|assets\/[\w.-]+\.(?:js|css|woff2?|png))$/.test(
        name,
      )
    )
      return send(404, {});
    try {
      const file = await readFile(new URL(name, root));
      if (name.startsWith("assets/"))
        res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
      res.writeHead(200, { "Content-Type": types[extname(name)] });
      res.end(file);
    } catch {
      return send(404, {});
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.FRAMEBOUND_PORT ?? 4317);
  createFamilyServer().listen(port, "127.0.0.1", () =>
    console.log("帧藏 · 家庭版 http://127.0.0.1:" + port),
  );
}
