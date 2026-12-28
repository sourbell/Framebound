// Personal build only. Cache the exact public thumbnail response, not a crop
// or re-encode. Never send a Douban session, profile, or API credential.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import catalog from "../public/catalog.json" with { type: "json" };
import { indexCatalog } from "../src/collection.js";
import { coverArt } from "../src/catalogue.js";
import { alternate, thumbnail } from "../src/artwork.js";

const run = promisify(execFile);
const root = fileURLToPath(new URL("../public/art/members/", import.meta.url));
const manifest = new URL("../src/member-thumbnails.json", import.meta.url);
const index = indexCatalog(catalog);
const numbered = new Set(
  catalog
    .flatMap((box) => box.program ?? [])
    .map((part) => part.spine)
    .filter(Boolean),
);
const entries = [
  ...index.members.values(),
  ...[...numbered].map((spine) => index.byNumber.get(spine)),
];
const names = {};
const digest = (value) =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

async function cache(film) {
  const original = coverArt(film).cover;
  const url = thumbnail(original);
  if (!url) throw Error("No verified source");
  const stem = digest(url);
  for (const suffix of [".webp", ".jpg", ".png"]) {
    const name = stem + suffix;
    const existing = await readFile(join(root, name)).catch(() => null);
    if (existing?.length > 512) return name;
  }
  const urls = [url, alternate(original, "cover")].filter(Boolean);
  for (const src of urls) {
    try {
      const { stdout } = await run(
        "curl",
        [
          "-q",
          "--fail",
          "--silent",
          "--show-error",
          "--location",
          "--proto",
          "=https",
          "--retry",
          "1",
          "--max-time",
          "18",
          src,
        ],
        { encoding: "buffer", maxBuffer: 2_000_000 },
      );
      const type =
        stdout.toString("ascii", 8, 12) === "WEBP"
          ? ".webp"
          : stdout.readUInt16BE(0) === 0xffd8
            ? ".jpg"
            : stdout.readUInt32BE(0) === 0x89504e47
              ? ".png"
              : null;
      if (!type || stdout.length < 512) throw Error("Invalid image response");
      const name = stem + type;
      await writeFile(join(root, name), stdout, { flag: "wx" });
      return name;
    } catch (error) {
      if (src === urls.at(-1)) throw error;
    }
  }
}

await mkdir(root, { recursive: true });
let cursor = 0;
async function worker() {
  while (cursor < entries.length) {
    const film = entries[cursor++];
    try {
      names[film.spine ?? film.imdb ?? film.memberKey] = await cache(film);
    } catch (error) {
      console.error(film.title, error.code ?? error.message);
      process.exitCode = 1;
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
console.log(
  "Cached",
  Object.keys(names).length,
  "of",
  entries.length,
  "member images",
);
if (!process.exitCode)
  await writeFile(
    manifest,
    JSON.stringify(names, Object.keys(names).sort(), 2) + "\n",
  );
