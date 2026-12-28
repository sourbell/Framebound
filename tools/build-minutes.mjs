// node tools/build-minutes.mjs TMDB_movie_dataset_v11.csv
// node tools/build-minutes.mjs --check  (offline)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import catalog from "../public/catalog.json" with { type: "json" };
import movieIds from "../src/tmdb-ids.json" with { type: "json" };
import ranked from "../src/tspdt-2026.json" with { type: "json" };
import list from "./tspdt-2026.json" with { type: "json" };
import { imdbId } from "../src/artwork.js";
import { filmKey, indexCatalog } from "../src/collection.js";
import { pollIndex, polls } from "../src/polls.js";
import { project } from "./category-projection.mjs";

const output = new URL("../src/film-minutes.json", import.meta.url);
const cc = indexCatalog(catalog);
const films = [
  ...catalog.filter((f) => !f.program && f.kind !== "set"),
  ...cc.members.values(),
];

// Preserve the ranked cuts, including both halves of Olympia and the
// 272-minute Mysteries of Lisbon. Never join a title or an IMDb ID alone.
const minutes = new Map();
assert.equal(list.length, 1000);
assert.equal(ranked.length, list.length);
for (const [i, [rank, id, , , , , runtime]] of list.entries()) {
  const [position, imdb, , , , , key] = ranked[i];
  assert.equal(rank, i + 1);
  assert.equal(position, rank);
  assert.equal(imdb, id);
  assert(key && !minutes.has(key));
  assert(Number.isInteger(runtime) && runtime > 0);
  minutes.set(key, runtime);
}

const targets = new Map();
for (const film of films) {
  const key = filmKey(film);
  if (minutes.has(key)) continue;
  const imdb = film.imdb ?? imdbId(film);
  const tmdb = film.memberKey ? film.tmdb : movieIds[imdb];
  if (!imdb || !tmdb) continue;
  assert(!targets.has(imdb), "Review duplicate CC identity: " + imdb);
  targets.set(imdb, { key, tmdb });
}

function generate(path) {
  const data = Object.fromEntries(minutes);
  for (const [id, , , , raw] of project(path, targets)) {
    const runtime = Number(raw);
    if (!Number.isInteger(runtime) || runtime <= 0) continue;
    const { key } = targets.get(id);
    if (Object.hasOwn(data, key)) assert.equal(data[key], runtime, id);
    data[key] = runtime;
  }
  return Object.fromEntries(
    Object.keys(data)
      .sort()
      .map((k) => [k, data[k]]),
  );
}

function check(data) {
  const allowed = new Set([...targets.values()].map(({ key }) => String(key)));
  for (const [key, value] of minutes) {
    assert.equal(data[key], value, "Wrong ranked cut: " + key);
    allowed.add(String(key));
  }
  for (const [key, value] of Object.entries(data)) {
    assert(allowed.has(key), "Unknown movie: " + key);
    assert(Number.isInteger(value) && value > 0, "Invalid runtime: " + key);
  }
  for (const poll of Object.values(polls))
    for (const film of pollIndex(poll, cc).films)
      assert(data[filmKey(film)], "Missing ranked runtime: " + film.title);
  const count = films.filter((f) => data[filmKey(f)]).length;
  console.log(
    `CC ${count}/${films.length}, all ranked works, ${Object.keys(data).length} unique films`,
  );
  assert(
    count >= 1622,
    "Incomplete CSV; review missing films before replacing the index",
  );
}

const arg = process.argv[2];
assert(arg, "Usage: node tools/build-minutes.mjs <CSV path | - | --check>");
const offline = arg === "--check";
const data = offline ? JSON.parse(readFileSync(output, "utf8")) : generate(arg);
check(data);
if (!offline) writeFileSync(output, JSON.stringify(data) + "\n");
