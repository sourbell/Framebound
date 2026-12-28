// Personal, non-commercial use only. Do not distribute the resulting snapshot.
// Information courtesy of IMDb (https://www.imdb.com). Used with permission.
// node tools/build-tspdt-ratings.mjs [douban_imdb_map.json] [cache-directory]
// Optional offline IMDb cache: title.ratings.tsv.gz and its original HTTP
// headers in header.txt. PtGen responses are cached per immutable commit.
import assert from "node:assert/strict";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import { createGunzip } from "node:zlib";
import list from "./tspdt-2026.json" with { type: "json" };
import catalog from "../src/imdb-ratings.json" with { type: "json" };
import bfi from "../src/bfi-ratings.json" with { type: "json" };
import douban from "../src/douban-ratings.json" with { type: "json" };

const [mappingPath, cache] = process.argv.slice(2);
const commit = douban.source.split("/").at(-1);
assert.match(commit, /^[0-9a-f]{40}$/);
const base = "https://raw.githubusercontent.com/ourbits/PtGen/" + commit;
const doubanAsOf = douban.asOf;
const entries = new Map();
for (const [, listed, , , year, , minutes] of list) {
  // The 272-minute cut of Mysteries of Lisbon, not the six-part series
  // linked by TSPDT. Confirmed against PtGen movie subject 3082472.
  const id = listed === "tt1236371" && minutes === 272 ? "tt20259142" : listed;
  assert.match(id, /^tt\d{7,}$/);
  // The official Olympia link identifies only part one of the 231-minute work.
  if (id === "tt0030522" || catalog.ratings[id] || bfi.films[id]) continue;
  assert(!entries.has(id), "Duplicate title: " + id);
  entries.set(id, { year, subjects: [] });
}
if (cache) mkdirSync(join(cache, commit), { recursive: true });

async function fetchJSON(path) {
  const local = cache && join(cache, commit, path.split("/").at(-1));
  if (local && existsSync(local))
    return JSON.parse(readFileSync(local, "utf8"));
  for (let tries = 0; ; tries++) {
    try {
      const response = await fetch(base + path, {
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 404) return null;
      assert(response.ok, "PtGen: " + response.status);
      const data = await response.json();
      if (local) writeFileSync(local, JSON.stringify(data));
      return data;
    } catch (error) {
      if (tries >= 2) throw error;
      await delay(1000 * (tries + 1));
    }
  }
}

async function readIMDb() {
  const gz = cache && join(cache, "title.ratings.tsv.gz");
  let input, date;
  if (gz && existsSync(gz)) {
    input = createReadStream(gz);
    date = readFileSync(join(cache, "header.txt"), "utf8").match(
      /^x-amz-meta-run-date:\s*(\S+)/im,
    )?.[1];
  } else {
    const response = await fetch(
      "https://datasets.imdbws.com/title.ratings.tsv.gz",
    );
    assert(response.ok, "IMDb: " + response.status);
    input = response.body;
    date = response.headers.get("x-amz-meta-run-date");
  }
  assert.match(date, /^\d{4}-\d\d-\d\d$/);
  const scores = new Map();
  await pipeline(input, createGunzip(), async (stream) => {
    let first = true;
    for await (const line of createInterface({
      input: stream,
      crlfDelay: Infinity,
    })) {
      if (first) {
        assert.equal(line, "tconst\taverageRating\tnumVotes");
        first = false;
        continue;
      }
      const id = line.slice(0, line.indexOf("\t"));
      if (!entries.has(id)) continue;
      const [, score, votes] = line.split("\t");
      assert(!scores.has(id) && +score >= 1 && +score <= 10 && +votes > 0, id);
      scores.set(id, +score);
    }
  });
  assert(scores.size > entries.size * 0.95, "Incomplete IMDb data");
  return { date, scores };
}

async function readDouban() {
  const mapping = mappingPath
    ? JSON.parse(readFileSync(mappingPath, "utf8"))
    : await fetchJSON("/internal_map/douban_imdb_map.json");
  for (const { dbid, imdbid, year } of mapping)
    entries
      .get(imdbid)
      ?.subjects.push({ subject: String(dbid), year: Number(year) });
  const scores = new Map();
  const queue = entries.entries();
  async function readSubjects() {
    for (const [id, { subjects, year }] of queue) {
      if (subjects.length !== 1) continue; // Multiple editions or individual parts.
      const [candidate] = subjects;
      if (!(Math.abs(candidate.year - parseInt(year)) <= 1)) continue;
      const { subject } = candidate;
      assert.match(subject, /^\d+$/);
      const row = await fetchJSON("/douban/" + subject + ".json");
      const score = Number(row?.douban_rating_average);
      const date = String(row?.update_at ?? "").slice(0, 10);
      if (
        !row ||
        (row.site && row.site !== "douban") ||
        (row.sid != null && String(row.sid) !== subject) ||
        (row.imdb_id && row.imdb_id !== id) ||
        (!row.imdb_id && Number(row.year) !== candidate.year) ||
        !(score >= 1 && score <= 10 && Number(row.douban_votes) > 0) ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        date > doubanAsOf
      )
        continue;
      scores.set(id, { subject, douban: score, doubanDate: date });
      if (scores.size % 100 === 0) console.log("PtGen scores:", scores.size);
    }
  }
  await Promise.all(Array.from({ length: 4 }, readSubjects));
  assert(scores.size > entries.size * 0.8, "Incomplete PtGen data");
  return scores;
}

const [{ date: imdbAsOf, scores }, subjects] = await Promise.all([
  readIMDb(),
  readDouban(),
]);
const films = {};
for (const id of [...entries.keys()].sort()) {
  if (!subjects.has(id) || !scores.has(id)) console.log("Missing score:", id);
  if (subjects.has(id) || scores.has(id))
    films[id] = { imdb: scores.get(id), ...subjects.get(id) };
}
writeFileSync(
  new URL("../src/tspdt-ratings.json", import.meta.url),
  JSON.stringify({ imdbAsOf, doubanAsOf, films }, null, 2) + "\n",
);
console.log({ titles: entries.size, imdb: scores.size, douban: subjects.size });
