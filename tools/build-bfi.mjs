// Run from criterion-extension: node tools/build-bfi.mjs critics.html [directors.html]
// Keep factual poll fields only. Tie order follows the source, not the CC catalogue.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import catalog from "../public/catalog.json" with { type: "json" };
import identities from "./bfi-identities.json" with { type: "json" };
import { filmKey, indexCatalog, normalize } from "../src/collection.js";

const index = indexCatalog(catalog);
const editions = new Map([
  ["Fear Eats the Soul", 198],
  ["Ugetsu Monogatari", 309],
  ["The Colour of Pomegranates", 918],
  ["Fanny and Alexander", 263], // 188-minute theatrical cut, not the television version
]);
const clean = (s) => s.trim().replace(/\s+/g, " ");
function readPoll(file, heading, total, overlap) {
  const page = readFileSync(file, "utf8");
  const raw = page
    .split('"componentState":{"results":')[1]
    ?.split(',"title":' + JSON.stringify(heading))[0];
  const results = JSON.parse(raw).sort((a, b) => a.rank - b.rank);
  assert.equal(results.length, total);
  const records = results.map(({ rank, tied, film: f }) => {
    const title = clean(f.name);
    const matches = [...(index.byName.get(normalize(title)) || [])].filter(
      (w) => Math.abs(w.year - f.year) <= 2,
    );
    assert(matches.length <= 1, title);
    const cc =
      editions.get(title) ?? (matches.length ? filmKey(matches[0]) : undefined);
    assert.equal(rank, results.findIndex((other) => other.rank === rank) + 1);
    assert.equal(
      tied,
      results.filter((other) => other.rank === rank).length > 1,
    );
    const image = f.image.relative;
    assert.equal(
      f.image.thumb,
      "https://core-cms.bfi.org.uk/sites/default/files/styles/responsive/public/" +
        image +
        "/960x540-cropped/" +
        image.split("/").at(-1),
    );
    const slug = f.url?.split("/").at(-1);
    if (slug) assert.equal(f.url, "/film/" + f.uuid + "/" + slug);
    else assert.equal(title, "Twin Peaks: The Return");
    const identity = identities[f.uuid];
    if (!cc) assert(identity?.zh, title);
    return {
      rank,
      tied,
      id: f.uuid,
      slug,
      title,
      year: Number(f.year),
      director: clean(f.credits.director),
      image,
      cc,
      identity: cc ? undefined : identity,
    };
  });
  assert.equal(new Set(records.map((r) => r.id)).size, records.length);
  assert.equal(
    new Set(records.map((r) => r.cc).filter(Boolean)).size,
    overlap,
    "Review new overlaps before updating.",
  );
  return records;
}

function save(name, records) {
  writeFileSync(
    "src/bfi-" + name + "-2022.json",
    "[\n" + records.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n",
  );
}
const critics = readPoll(
  process.argv[2],
  "The Greatest Films of All Time",
  264,
  157,
);
if (process.argv[3]) {
  const directors = readPoll(
    process.argv[3],
    "Directors’ 100 Greatest Films of All Time",
    104,
    76,
  );
  // The official polls use the same film UUIDs. Store shared artwork, CC links
  // and provider identities once, while retaining each poll's order and ties.
  const byId = new Map(critics.map((row) => [row.id, row]));
  const rows = directors.map((row) => {
    const original = byId.get(row.id);
    if (!original) return row;
    const { id, rank, tied } = row;
    assert.deepEqual(row, { ...original, rank, tied });
    return { id, rank, tied };
  });
  assert.equal(rows.filter((row) => !row.title).length, 93);
  save("directors", rows);
}
save("critics", critics);
