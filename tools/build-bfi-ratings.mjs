// Personal, non-commercial use only. Do not distribute the resulting snapshot.
// Information courtesy of IMDb (https://www.imdb.com). Used with permission.
// node tools/build-bfi-ratings.mjs
// Use IMDb's public TSV and the exact PtGen commit used for the CC catalogue.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import critics from "../src/bfi-critics-2022.json" with { type: "json" };
import directors from "../src/bfi-directors-2022.json" with { type: "json" };
import douban from "../src/douban-ratings.json" with { type: "json" };

const works = new Map();
for (const { identity, year } of [...critics, ...directors]) {
  if (!identity) continue; // CC entries and shared poll references
  const { imdb, douban: subject } = identity;
  assert.match(imdb, /^tt\d{7,}$/);
  if (subject) assert.match(subject, /^\d+$/);
  if (works.has(imdb)) assert.deepEqual(works.get(imdb), { subject, year });
  works.set(imdb, { subject, year });
}

const imdb = await fetch("https://datasets.imdbws.com/title.ratings.tsv.gz");
assert(imdb.ok, "Could not read IMDb: " + imdb.status);
const imdbAsOf = imdb.headers.get("x-amz-meta-run-date");
assert.match(imdbAsOf, /^\d{4}-\d\d-\d\d$/);
const scores = new Map();
await pipeline(imdb.body, createGunzip(), async (input) => {
  let first = true;
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (first) {
      assert.equal(line, "tconst\taverageRating\tnumVotes");
      first = false;
      continue;
    }
    const id = line.slice(0, line.indexOf("\t"));
    if (!works.has(id)) continue;
    const [, rating, votes] = line.split("\t");
    assert(!scores.has(id), "Duplicate IMDb title: " + id);
    assert(+rating >= 1 && +rating <= 10 && +votes > 0, id);
    scores.set(id, +rating);
  }
});
assert(scores.size > works.size * 0.9, "Incomplete IMDb dataset");

const doubanAsOf = douban.asOf;
const commit = douban.source.split("/").at(-1);
assert.match(commit, /^[0-9a-f]{40}$/);
const base = "https://raw.githubusercontent.com/ourbits/PtGen/" + commit;
const subjects = new Map();
const queue = works.entries();
async function readSubjects() {
  for (const [id, { subject, year }] of queue) {
    if (!subject) continue; // Never substitute a single part for the whole film.
    const response = await fetch(base + "/douban/" + subject + ".json");
    if (response.status === 404) continue;
    assert(response.ok, "Could not read PtGen: " + response.status);
    const row = await response.json();
    const score = Number(row?.douban_rating_average);
    const date = String(row?.update_at ?? "").slice(0, 10);
    if (
      !row ||
      (row.site && row.site !== "douban") ||
      (row.sid != null && String(row.sid) !== subject) ||
      (row.imdb_id && row.imdb_id !== id) ||
      (!row.imdb_id && Number(row.year) !== year) ||
      !(score >= 1 && score <= 10 && Number(row.douban_votes) > 0) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      date > doubanAsOf
    )
      continue;
    subjects.set(id, { douban: score, doubanDate: date });
  }
}
await Promise.all(Array.from({ length: 4 }, readSubjects));
assert(subjects.size > works.size * 0.7, "Incomplete PtGen data");

const films = {};
for (const id of [...works.keys()].sort()) {
  if (!subjects.has(id) || !scores.has(id)) console.log("Missing score:", id);
  if (subjects.has(id) || scores.has(id))
    films[id] = { imdb: scores.get(id), ...subjects.get(id) };
}
writeFileSync(
  new URL("../src/bfi-ratings.json", import.meta.url),
  JSON.stringify({ imdbAsOf, doubanAsOf, films }, null, 2) + "\n",
);
console.log({ titles: works.size, imdb: scores.size, douban: subjects.size });
