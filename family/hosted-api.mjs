import { readPublicPage } from "./public-lists.mjs";
import { posters, posterFailure, serveArt } from "./poster-api.mjs";
import { accountId } from "../src/family/account.js";
import { checkDocument } from "../src/family/document.js";
import { SiteError, supabaseGateway } from "./auth.mjs";

// No sessions, member IDs or job state are retained by a function instance.
// A verified session is required even when deployment protection is off.
export function hostedHandler({
  gateway = supabaseGateway(),
  page = readPublicPage,
  posterAPI = posters(),
  loadImage,
} = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    const send = (code, data) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    const path = req.url.split("?")[0];
    const art = path.startsWith("/api/art/") && req.method === "GET";
    if (!art && req.method !== "POST") return send(405, {});
    if (
      !req.headers.host ||
      (!art &&
        (req.headers.origin !== "https://" + req.headers.host ||
          req.headers["content-type"]?.split(";")[0] !== "application/json"))
    )
      return send(403, {});
    try {
      if (art) {
        await gateway.session(req, res);
        return serveArt(res, path, loadImage);
      }
      const limit = path === "/api/library" ? 3800000 : 8192;
      const length = Number(req.headers["content-length"] || 0);
      if (length > limit) return send(413, {});
      let body = req.body;
      if (body === undefined) {
        const chunks = [];
        let size = 0;
        for await (const c of req) {
          size += c.length;
          if (size > limit) return send(413, {});
          chunks.push(c);
        }
        body = Buffer.concat(chunks);
      }
      if (typeof body === "string" || Buffer.isBuffer(body))
        body = JSON.parse(body);
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Buffer.byteLength(JSON.stringify(body)) > limit
      )
        return send(400, {});
      if (path === "/api/auth") {
        if (body.op === "accept" || body.op === "login")
          return send(200, await gateway.enter(body.op, body, res));
        if (body.op === "logout")
          return send(200, await gateway.logout(req, res));
      }
      const member = await gateway.session(req, res);
      // A second tab may already have signed in as someone else. Never handle
      // a write from the first tab under the new user's authorization.
      if (path === "/api/auth" && body.op === "session")
        return send(200, { user: member.user });
      if (body.owner !== member.user.id)
        return send(401, { error: "账号已切换，请重新登录。" });
      if (path === "/api/auth" && body.op === "invite") {
        if (member.user.role !== "owner")
          return send(403, { error: "仅管理员可邀请成员。" });
        return send(200, { invite: await gateway.issue(body.email) });
      }
      if (path === "/api/library") {
        if (body.op === "read" || body.op === "head")
          return send(200, await gateway.read(member, body.op === "head"));
        if (
          body.op !== "save" ||
          !Number.isSafeInteger(body.expected) ||
          body.expected < 0
        )
          return send(400, {});
        const snapshot = checkDocument(body.document);
        return send(200, await gateway.save(member, body.expected, snapshot));
      }
      if (path === "/api/posters") return send(200, await posterAPI(body));
      if (path !== "/api/page") return send(404, {});
      const { list, start, category } = body;
      const projection = {
        account: accountId(body.account),
        list,
        start,
        category,
      };
      const result = await page(projection);
      return send(200, { ...projection, page: result });
    } catch (error) {
      if (error instanceof SiteError)
        return send(error.status, { error: error.message });
      if (path === "/api/auth" || path === "/api/library" || art)
        return send(400, { error: "请求无效，原有数据已保留。" });
      if (path === "/api/posters") return posterFailure(error, send);
      return send(400, {
        error: /[\u4e00-\u9fff]/.test(error.message)
          ? error.message
          : "无法读取公开片单，请稍后再试。",
      });
    }
  };
}
