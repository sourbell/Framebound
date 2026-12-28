// node tools/build-tspdt.mjs [--check]
// The two official 2026 sources joined by rank: table (year and duration)
// and ascending list (IMDb link, display credits, still filename).
// https://theyshootpictures.com/gf1000_all1000films_table.php
// https://theyshootpictures.com/gf1000_rank1-1000.htm
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import catalog from "../public/catalog.json" with { type: "json" };
import critics from "../src/bfi-critics-2022.json" with { type: "json" };
import directors from "../src/bfi-directors-2022.json" with { type: "json" };
import meta from "../src/tspdt-meta.json" with { type: "json" };
import ratings from "../src/tspdt-ratings.json" with { type: "json" };
import list from "./tspdt-2026.json" with { type: "json" };
import { indexCatalog, filmKey } from "../src/collection.js";
import { imdbId } from "../src/artwork.js";

const cc = indexCatalog(catalog);
const keys = new Map();
function add(id, key) {
  if (!id) return;
  assert(!keys.has(id) || keys.get(id) === key, "Review duplicate " + id);
  keys.set(id, key);
}
for (const f of [...catalog, ...cc.members.values()]) {
  if (!f.program && f.kind !== "set") add(f.imdb ?? imdbId(f), filmKey(f));
}
for (const { id, identity } of [...critics, ...directors]) {
  if (identity) add(identity.imdb, "bfi:" + id);
}
const total = 1000;
assert.equal(list.length, total);
const rows = list.map(
  ([rank, id, title, director, year, country, minutes, image], i) => {
    assert.equal(rank, i + 1);
    assert.match(id, /^tt\d{7,}$/);
    assert.match(image, /^[\w.-]+\.jpg$/i);
    assert(title && director && country && minutes > 0);
    assert(
      Number.isInteger(year) || (year === "1988-98" && id === "tt6677224"),
    );
    let key = keys.get(id);
    // Both lists count Olympia as one complete work. The outgoing IMDb link
    // is part I only: use neither its player/subject ID nor its ratings.
    if (id === "tt0030522") {
      assert.deepEqual([year, minutes, title], [1938, 231, "Olympia"]);
      const pair = cc.byNumber
        .get(900)
        .program.find(
          (f) => f.year === 1938 && f.title.startsWith("Olympia —"),
        );
      assert(pair && !pair.imdb && !pair.douban);
      key = filmKey(pair);
    }
    if (!key) {
      const film = meta[id];
      assert(film?.zh, "Unresolved identity: " + title);
      const imdb = film.imdb ?? id;
      const score = ratings.films[imdb];
      if (score?.subject) assert.equal(film.douban, score.subject, title);
      key = "imdb:" + imdb;
    }
    return [rank, id, title, director, year, image, key];
  },
);
for (const col of [1, 5, 6])
  assert.equal(new Set(rows.map((r) => r[col])).size, total);
const path = new URL("../src/tspdt-2026.json", import.meta.url);
if (process.argv.includes("--check")) {
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), rows);
} else {
  writeFileSync(
    path,
    "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n",
  );
}
console.log(
  "TSPDT 2026:",
  rows.length,
  "works,",
  Object.keys(meta).length,
  "new identities",
);
