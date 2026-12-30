// Offline projection from reviewed TV metadata, never from a personal archive.
// node tools/series-catalog.mjs --check | --gaps | --audit input.json | --art input.json
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import catalogue from "../src/tv-catalog.json" with { type: "json" };

const target = new URL("../src/tv-art.json", import.meta.url);
const slug = (path) =>
  typeof path === "string" && /^[A-Za-z0-9]{4,64}$/.test(path);
const language = (lang) => typeof lang === "string" && /^[a-z]{2}$/.test(lang);
const eligible = (show) =>
  /^tv[1-9]\d*$/.test(show.id) &&
  show.tmdb !== null &&
  !show.eras &&
  !show.labels;
const validSlot = (show, n) =>
  Number.isSafeInteger(n) && n > 0 && n <= show.ids.length;

// A season newly reported by a provider may be a special, a different cut,
// or still unreleased. Report it to the maintainer; never append by position.
export function projectArt(shows, metadata, year = new Date().getFullYear()) {
  const art = {},
    additions = [];
  for (const show of shows) {
    if (!eligible(show)) continue;
    const source = metadata[show.tmdb ? "tv" + show.tmdb : show.id];
    const first = Number(
      source?.title
        ?.match(/\((?:TV [^)]*?)(?:19|20)\d{2}\)/)?.[0]
        ?.slice(-5, -1),
    );
    if (!first || Math.abs(first - show.year) > 1) continue;
    const [lang, path, score, locale] = source.logo ?? [];
    const item = {};
    if (
      language(lang) &&
      slug(path) &&
      Number.isFinite(score) &&
      score >= 55 &&
      score <= 100 &&
      locale?.split("-")[0] === lang
    )
      item.logo = [lang, path];
    if (!show.whole) {
      const used = new Set();
      for (const [n, stem, release] of source.seasons ?? []) {
        if (
          !Number.isSafeInteger(n) ||
          n <= 0 ||
          !Number.isInteger(release) ||
          release < show.year - 1 ||
          release > year
        )
          continue;
        if (n > show.ids.length) {
          additions.push([show.id, n, release]);
          continue;
        }
        const expected = n === 1 ? show.year : show.volumes?.[n]?.[0];
        if (
          !slug(stem) ||
          used.has(stem) ||
          (expected && Math.abs(expected - release) > 1) ||
          show.ids.length === 1
        )
          continue;
        (item.seasons ??= {})[n] = stem;
        used.add(stem);
      }
    }
    if (item.logo || item.seasons) art[show.id] = item;
  }
  return { art, additions };
}

export function checkCatalog(shows, art) {
  const index = new Map(),
    claimed = new Set();
  let slots = 0,
    linked = 0,
    covered = 0,
    complete = 0,
    logos = 0,
    posters = 0,
    zh = 0;
  function checkSubject(id) {
    assert(Number.isSafeInteger(id) && id > 0, "Invalid subject: " + id);
    assert(!claimed.has(id), "Duplicate subject: " + id);
    claimed.add(id);
  }
  for (const show of shows) {
    assert(!index.has(show.id), "Duplicate series: " + show.id);
    if (show.tmdb != null)
      assert(
        Number.isSafeInteger(show.tmdb) && show.tmdb > 0,
        "Invalid TMDB id: " + show.id,
      );
    for (const [slot, edition] of Object.entries(show.editions ?? {})) {
      const [id, name, poster, back] = edition;
      assert(
        validSlot(show, +slot) &&
          String(+slot) === slot &&
          edition.length === 4 &&
          Number.isSafeInteger(id) &&
          id > 0 &&
          typeof name === "string" &&
          name.trim() &&
          slug(poster) &&
          slug(back),
        "Invalid edition: " + show.id + " " + slot,
      );
    }
    index.set(show.id, show);
    slots += show.ids.length;
    covered += Number(show.ids.some(Boolean));
    complete += Number(show.ids.every(Boolean));
    for (const id of show.ids)
      if (id !== 0) {
        checkSubject(id);
        linked++;
      }
    for (const [n, aliases] of Object.entries(show.subjectAliases ?? {})) {
      assert(
        validSlot(show, +n) && show.ids[n - 1],
        "Missing primary season: " + show.id,
      );
      for (const id of aliases) checkSubject(id);
    }
    if (show.legacySeasons)
      assert(
        show.whole &&
          Number.isSafeInteger(show.legacySeasons) &&
          show.legacySeasons > 1,
      );
  }
  for (const [id, item] of Object.entries(art)) {
    const show = index.get(id);
    assert(show && eligible(show), "Check production " + id);
    if (item.logo) {
      const [lang, path] = item.logo;
      assert(
        item.logo.length === 2 && language(lang) && slug(path),
        "Invalid logo " + id,
      );
      logos++;
      if (lang === "zh") zh++;
    }
    const used = new Set();
    for (const [n, stem] of Object.entries(item.seasons ?? {})) {
      assert(
        !show.whole && validSlot(show, +n) && String(+n) === n,
        "Invalid season " + id + " " + n,
      );
      assert(
        slug(stem) && !used.has(stem),
        "Invalid or duplicate poster " + id + " " + n,
      );
      used.add(stem);
      posters++;
    }
  }
  return {
    shows: index.size,
    covered,
    complete,
    slots,
    linked,
    subjects: claimed.size,
    logos,
    zh,
    posters,
  };
}

function main([mode, input]) {
  const lookup = new Map(catalogue.map((s) => [s.id, s]));
  if (mode === "--gaps") {
    for (const s of catalogue) {
      const missing = s.ids.flatMap((id, i) => (id ? [] : [i + 1]));
      if (missing.length) console.log(s.id, s.cn, missing.join(","));
    }
    return;
  }
  if (mode === "--check") {
    console.log(
      checkCatalog(catalogue, JSON.parse(readFileSync(target, "utf8"))),
    );
    return;
  }
  assert(
    ["--art", "--audit"].includes(mode) && input,
    "Use --check, --gaps, --audit input.json or --art input.json",
  );
  const { art, additions } = projectArt(
    catalogue,
    JSON.parse(readFileSync(input, "utf8")),
  );
  console.log(checkCatalog(catalogue, art));
  if (mode === "--audit") {
    for (const [id, n, y] of additions)
      console.log(id, lookup.get(id).cn, "S" + n, y);
    return;
  }
  const prior = JSON.parse(readFileSync(target, "utf8"));
  assert(
    Object.keys(art).length >= Object.keys(prior).length * 0.95,
    "Incomplete metadata. Run --audit before replacing the art index.",
  );
  const rows = Object.entries(art).map(
    ([id, item]) => "  " + JSON.stringify(id) + ": " + JSON.stringify(item),
  );
  writeFileSync(target, "{\n" + rows.join(",\n") + "\n}\n");
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main(process.argv.slice(2));
