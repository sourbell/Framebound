// Build-time catalogue maintenance only. No credentials, cookies or viewing history.
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import catalog from "../public/catalog.json" with { type: "json" };
import reviewed from "../src/title-art.json" with { type: "json" };
import { titleKey } from "../src/artwork.js";

const cache = process.argv[2];
if (!cache)
  throw new Error("Specify a working directory for the metadata cache");
await mkdir(cache, { recursive: true });
const languages = {
  France: "fr",
  Japan: "ja",
  Italy: "it",
  Sweden: "sv",
  Germany: "de",
  "West Germany": "de",
  Mexico: "es",
  "Soviet Union": "ru",
  "Hong Kong": "zh",
  Denmark: "da",
  India: "bn",
  Iran: "fa",
  Czechoslovakia: "cs",
  Spain: "es",
  Poland: "pl",
  Taiwan: "zh",
  Belgium: "fr",
  "South Korea": "ko",
  Brazil: "pt",
  Norway: "no",
  Portugal: "pt",
  Romania: "ro",
  Cuba: "es",
  Hungary: "hu",
  China: "zh",
  Guatemala: "es",
  Austria: "de",
  Turkey: "tr",
  Finland: "fi",
  Argentina: "es",
  Philippines: "tl",
  Greece: "el",
  Netherlands: "nl",
  Bangladesh: "bn",
  Egypt: "ar",
  Morocco: "ar",
  Thailand: "th",
  Indonesia: "id",
  Ukraine: "uk",
  Latvia: "lv",
  "Republic of Macedonia": "mk",
};
const curl = promisify(execFile);
let stopped = false,
  next = 0,
  retries = 0;
async function throttle() {
  while (!stopped && next > Date.now())
    await delay(Math.min(15000, next - Date.now()));
  next = Date.now() + 520;
}
async function load(id, lang) {
  const file = join(cache, id + "-" + lang + ".json");
  try {
    const cached = JSON.parse(await readFile(file, "utf8"));
    if (!alternates || cached.logos.length || !cached.available.includes(lang))
      return cached;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await throttle();
  if (stopped) throw new Error("Stopped");
  const route = typeof id === "string" ? "tv/" + id.slice(3) : "movie/" + id;
  const url =
    "https://www.themoviedb.org/" +
    route +
    "/images/logos?image_language=" +
    lang;
  const { stdout } = await curl(
    "curl",
    [
      "-sSL",
      "--compressed",
      "--max-time",
      "18",
      "-w",
      "\n%{http_code} %{url_effective}",
      url,
    ],
    { maxBuffer: 4500000 },
  );
  const [status, finalURL] = stdout
    .slice(stdout.lastIndexOf("\n") + 1)
    .split(" ");
  if (status === "429" && retries++ < 3) {
    next = Date.now() + 90000;
    console.warn("Rate limit, pausing 90s");
    return load(id, lang);
  }
  if (status === "429" || status === "403") stopped = true;
  const match = finalURL.match(
    /^https:\/\/www\.themoviedb\.org\/((?:movie|tv)\/\d+)(?:-[^/?]*)?\/images\/logos(?:\?|$)/,
  );
  if (
    status !== "200" ||
    match?.[1] !== route ||
    !stdout.includes("/images/logos")
  ) {
    throw new Error("Unexpected response: " + status + " for " + id);
  }
  const paths = new Set();
  const logos = [];
  for (const [, path, width, height, language] of stdout.matchAll(
    /data-image-kind="title_logo" data-image-url="https:\/\/image\.tmdb\.org\/t\/p\/original\/([a-zA-Z0-9]+)\.(?:png|svg)" data-image-width="(\d+)" data-image-height="(\d+)" data-language="([A-Za-z-]+)"/g,
  )) {
    const code = language.split("-")[0].toLowerCase();
    if (paths.has(path) || !/^[a-z]{2}$/.test(code)) continue;
    paths.add(path);
    logos.push({
      path,
      width: Number(width),
      height: Number(height),
      language: code,
      locale: language,
    });
  }
  const available = Array.from(
    stdout.matchAll(/id="image_language_([a-z]{2})"/g),
    (m) => m[1],
  );
  const result = { id, lang, available, logos };
  await writeFile(file, JSON.stringify(result));
  return result;
}

const alternates = process.argv.includes("--alternates");
const chinese = process.argv.includes("--chinese");
// A prior lookup in any language includes the set of available locales.
// Only revisit reviewed titles that might actually have a Chinese logo.
const hasChinese = new Map();
if (chinese) {
  for (const file of await readdir(cache)) {
    if (!file.endsWith(".json")) continue;
    const page = JSON.parse(await readFile(join(cache, file), "utf8"));
    hasChinese.set(
      page.id,
      hasChinese.get(page.id) ||
        page.available.includes("zh") ||
        page.logos.some((logo) => logo.language === "zh"),
    );
  }
}
const proposed = alternates
  ? JSON.parse(await readFile(join(cache, "../proposals.json"), "utf8"))
  : {};
const jobs = catalog.filter((f) => {
  const id = titleKey(f);
  return (
    id &&
    (chinese
      ? reviewed[id]?.[0] !== "zh" && hasChinese.get(id) !== false
      : !reviewed[id]) &&
    !proposed[id] &&
    (!process.argv.includes("--series") || typeof id === "string")
  );
});
let done = 0,
  errors = 0;
async function work() {
  while (!stopped && jobs.length) {
    const film = jobs.shift();
    const id = titleKey(film);
    // Production country only prioritises which translations to check.
    // Do not infer identity from it (or treat every co-production alike).
    const original = [1195, 1201].includes(film.spine)
      ? "en"
      : [489, 1148, 1292].includes(film.spine)
        ? "hi"
        : (languages[film.country] ?? "en");
    try {
      const page = await load(id, chinese ? "zh" : original);
      if (!chinese && original !== "zh" && page.available.includes("zh"))
        await load(id, "zh");
      if (
        !chinese &&
        original !== "en" &&
        page.available.includes("en") &&
        (!page.logos.some(
          (l) =>
            l.language === original &&
            l.width >= 300 &&
            l.width / l.height >= 1.35 &&
            l.width / l.height <= 9,
        ) ||
          alternates)
      )
        await load(id, "en");
    } catch (error) {
      if (++errors <= 6 || stopped) console.warn(id, error.message.slice(-150));
    }
    if (++done % 50 === 0) console.log({ done, errors });
  }
}
await Promise.all(Array.from({ length: 5 }, work));
console.log({ done, errors, remaining: jobs.length });
if (errors || stopped) process.exitCode = 1;
