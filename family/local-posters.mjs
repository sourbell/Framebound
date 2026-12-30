import { readFileSync } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { tmdbClient, downloadPoster, posterPath } from "./tmdb-client.mjs";

export const root = new URL("../cache/posters/", import.meta.url);
export function localToken() {
  if (process.env.TMDB_READ_ACCESS_TOKEN)
    return process.env.TMDB_READ_ACCESS_TOKEN;
  // A local operator can opt into an existing configuration file. Never
  // inspect other workspaces by default or bundle this private override.
  try {
    const config = new URL("../private/tmdb-source.json", import.meta.url);
    const { file } = JSON.parse(readFileSync(config, "utf8"));
    if (typeof file !== "string" || !file) return undefined;
    const text = readFileSync(new URL(file, config), "utf8");
    return text.match(
      /^\s*TMDB_READ_ACCESS_TOKEN\s*=\s*["']?(eyJ[\w.-]+)/m,
    )?.[1];
  } catch {
    return undefined;
  }
}
export async function put(dir, name, bytes) {
  const folder = new URL(dir + "/", root);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const tmp = new URL(randomUUID() + ".part", folder);
  await writeFile(tmp, bytes, { mode: 0o600 });
  await rename(tmp, new URL(name, folder));
}
function cached(folder, fn) {
  const active = new Map();
  return async (...args) => {
    const name =
      createHash("sha256").update(JSON.stringify(args)).digest("hex") + ".json";
    const url = new URL(folder + "/" + name, root);
    if (active.has(name)) return active.get(name);
    const job = (async () => {
      try {
        if (Date.now() - (await stat(url)).mtimeMs < 14 * 86400000)
          return JSON.parse(await readFile(url, "utf8"));
      } catch {}
      const fresh = await fn(...args);
      await put(folder, name, JSON.stringify(fresh));
      return fresh;
    })();
    active.set(name, job);
    try {
      return await job;
    } finally {
      active.delete(name);
    }
  };
}
export const cacheQueries = (fn = tmdbClient(localToken())) =>
  cached("queries", fn);
export async function localImage(path) {
  if (!posterPath(path)) throw Error("海报地址无效。");
  const name = path.slice(1);
  try {
    const buf = await readFile(new URL("images/" + name, root));
    const end = buf.indexOf(10);
    const type = buf.subarray(0, end).toString();
    if (/^image\/(jpeg|webp|png|avif)$/.test(type))
      return { type, bytes: buf.subarray(end + 1) };
  } catch {}
  const art = await downloadPoster(path);
  await put(
    "images",
    name,
    Buffer.concat([Buffer.from(art.type + "\n"), art.bytes]),
  );
  return art;
}

export function resultKey(row) {
  return (
    createHash("sha256")
      .update(
        JSON.stringify([
          row.title,
          row.year || 0,
          row.medium,
          row.aliases || [],
        ]),
      )
      .digest("hex") + ".json"
  );
}
export async function readResult(row) {
  try {
    const data = JSON.parse(
      await readFile(new URL("matches/" + resultKey(row), root), "utf8"),
    );
    if (
      data.checked ||
      data.at > Date.now() - (data.state === "found" ? 30 : 7) * 86400000
    )
      return data;
  } catch {}
  return null;
}
export async function writeResult(row, result) {
  const data = { ...result, at: Date.now() };
  await put("matches", resultKey(row), JSON.stringify(data));
  return data;
}
