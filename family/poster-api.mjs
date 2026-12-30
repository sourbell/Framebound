import { tmdbClient, posterPath, downloadPoster } from "./tmdb-client.mjs";
import { artFor, resolvePoster, search } from "./poster-match.mjs";

export const validArtURL = (path) =>
  path.startsWith("/api/art/") && posterPath(path.slice(8));
export async function serveArt(res, path, load = downloadPoster) {
  if (!validArtURL(path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const { bytes, type } = await load(path.slice(8));
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": bytes.length,
      "Cache-Control": "private, max-age=2592000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    res.end(bytes);
  } catch {
    res.writeHead(502, { "Cache-Control": "no-store" });
    res.end();
  }
}
export function posters({
  request = tmdbClient(process.env.TMDB_READ_ACCESS_TOKEN),
  readMatch,
  saveMatch,
} = {}) {
  return async (payload) => {
    if (payload?.op === "search")
      return { items: await search(request, payload.type, payload.query) };
    if (payload?.op === "art")
      return {
        item: await artFor(request, {
          type: payload.type,
          id: payload.id,
          season: payload.season,
        }),
      };
    if (payload?.op === "match" && payload.row) {
      const row = payload.row;
      const prior = await readMatch?.(row);
      if (prior) return prior;
      const value = await resolvePoster(request, row);
      if (saveMatch) await saveMatch(row, value);
      return value;
    }
    if (
      payload?.op === "cached" &&
      readMatch &&
      Array.isArray(payload.rows) &&
      payload.rows.length <= 80
    ) {
      return { results: await Promise.all(payload.rows.map(readMatch)) };
    }
    throw Error("海报请求无效。");
  };
}
export function posterFailure(error, send) {
  const status = error.status === 429 ? 429 : error.status ? 502 : 400;
  const message = /[\u4e00-\u9fff]/.test(error.message)
    ? error.message
    : "暂时无法读取海报。";
  return send(status, {
    error: message,
    retryAfter: error.retryAfter || undefined,
  });
}
