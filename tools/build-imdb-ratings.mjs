// Personal, non-commercial use only. Do not redistribute the resulting snapshot.
// Information courtesy of IMDb (https://www.imdb.com). Used with permission.
// https://data.imdb.com/non-commercial-datasets/
//
// Read x-amz-meta-run-date from the official file's HTTP response, not the
// local download date. Pass that YYYY-MM-DD as the first argument. Examples:
//   node tools/build-imdb-ratings.mjs YYYY-MM-DD /cache/title.ratings.tsv.gz
//   curl -fsSL https://datasets.imdbws.com/title.ratings.tsv.gz |
//     node tools/build-imdb-ratings.mjs YYYY-MM-DD -
// No credentials, watch records or catalogue IDs are sent to IMDb.
import assert from "node:assert/strict";
import { createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import catalog from "../public/catalog.json" with { type: "json" };
import { imdbId } from "../src/artwork.js";

const source = "https://datasets.imdbws.com/title.ratings.tsv.gz";
const [asOf, input = "-"] = process.argv.slice(2);
assert(
  /^\d{4}-\d\d-\d\d$/.test(asOf) &&
    Number.isFinite(Date.parse(asOf)) &&
    new Date(asOf).toISOString().startsWith(asOf),
  "Usage: node tools/build-imdb-ratings.mjs YYYY-MM-DD [title.ratings.tsv.gz|-]",
);

const ids = new Set();
for (const film of catalog) {
  if (film.program) {
    // Numbered members already have their own canonical catalogue entry.
    for (const part of film.program)
      if (!part.spine && part.imdb) ids.add(part.imdb);
  } else {
    const id = imdbId(film);
    if (id) ids.add(id);
  }
}
for (const id of ids) assert.match(id, /^tt\d{7,}$/);

const matches = new Map();
async function readRatings(stream) {
  let header = true;
  for await (const line of createInterface({
    input: stream,
    crlfDelay: Infinity,
  })) {
    if (header) {
      assert.equal(
        line,
        "tconst\taverageRating\tnumVotes",
        "Unexpected IMDb TSV header",
      );
      header = false;
      continue;
    }
    const id = line.slice(0, line.indexOf("\t"));
    if (!ids.has(id)) continue;
    const [, raw, votes] = line.split("\t");
    const score = Number(raw);
    assert(
      score >= 1 && score <= 10 && Number(votes) > 0,
      "Invalid rating for " + id,
    );
    assert(!matches.has(id), "Duplicate IMDb title: " + id);
    matches.set(id, score);
  }
}

// Keep the previous snapshot intact if the stream fails or is truncated.
const stream = input === "-" ? process.stdin : createReadStream(input);
if (input.endsWith(".tsv")) await pipeline(stream, readRatings);
else await pipeline(stream, createGunzip(), readRatings);
assert(
  matches.size > ids.size * 0.9,
  "Incomplete IMDb dataset: review before replacing the snapshot",
);
const ratings = Object.fromEntries(
  [...matches].sort(([a], [b]) => a.localeCompare(b)),
);
writeFileSync(
  new URL("../src/imdb-ratings.json", import.meta.url),
  JSON.stringify({ asOf, source, ratings }, null, 2) + "\n",
);
console.log(
  asOf,
  matches.size + " rated / " + ids.size + " distinct catalogue titles",
);
