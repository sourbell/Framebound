// Node 22+. See PLAYER-IDS.md for the input projection and reviewed exceptions.
// Deliberately offline: the player's URL never needs a TMDB API credential.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import art from "../src/backdrop-ids.json" with { type: "json" };

const output = new URL("../src/tmdb-ids.json", import.meta.url);
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const titles = new Map(Object.values(art));
assert.equal(titles.size, Object.keys(art).length, "Repeated IMDb ID");

// IMDb -> Wikidata P4947 (movie, never P4983/series), plus the
// separately verified TV-film release of The Ballad of Gregorio Cortez.
const reviewed = {
  tt0112631: 66133, // Carl Th. Dreyer—My Metier
  tt0443455: 27359, // Brand upon the Brain!
  tt0469772: 106194, // Bergman Island (Nyreröd, 2006)
  tt0460480: 82404, // Colossal Youth
  tt3581384: 339790, // Burroughs: The Movie
  tt0102497: 216046, // Revenge (Shinarbaev)
  tt0083613: 218500, // The Ballad of Gregorio Cortez
  tt3505094: 399464, // Tiny: The Life of Erin Blackwell
  tt0069996: 90106, // Don’t Play Us Cheap
  tt10365870: 665429, // Eyimofe
  tt0031544: 249619, // Two Girls on the Street
  tt0181517: 329587, // Drylongso
  tt27503384: 976893, // Perfect Days
  tt0073467: 432907, // Not a Pretty Picture
  tt21192142: 994108, // All of Us Strangers
  tt28607951: 1064213, // Anora
  tt4772188: 823219, // Flow
  tt5537002: 466420, // Killers of the Flower Moon
  tt27714581: 1124566, // Sentimental Value
  tt36491653: 1456349, // It Was Just an Accident
  tt0099028: 41326, // American Dream
  tt27847051: 1220564, // The Secret Agent
  tt31688586: 1254808, // Nouvelle Vague
  tt1312221: 1062722, // Frankenstein
  tt14205554: 803796, // KPop Demon Hunters
  tt30446847: 1069905, // Jay Kelly
};

const excluded = new Set([
  "tt0139776",
  "tt0070644",
  "tt0094562",
  "tt6725158",
  "tt0080196",
  "tt0070904",
  "tt0092337",
  "tt0068028",
  "tt6704972", // series
  "tt0053114", // #0480 contains all three films; this ID only means Part I.
]);
const alternateStills = { tt0097202: 10835, tt0104684: 11782, tt0118694: 843 };

function generate(source) {
  const result = { ...reviewed };
  // Accept the existing artwork snapshot or a projected TMDB dump.
  const rows = Array.isArray(source)
    ? source
    : Object.entries(source).map(([imdb_id, { id, backdrop }]) => ({
        imdb_id,
        id,
        backdrop_path: backdrop,
      }));
  for (const { imdb_id: imdb, id, backdrop_path } of rows) {
    const still = titles.get(imdb);
    if (!still || excluded.has(imdb)) continue;
    // Using the same IMDb ID *and* the same public still avoids guessing
    // between alternative releases sharing a title or a year.
    if (
      alternateStills[imdb] !== Number(id) &&
      backdrop_path !== "/" + still + ".jpg"
    )
      continue;
    assert(
      !result[imdb] || result[imdb] === Number(id),
      "Conflicting records for " + imdb,
    );
    result[imdb] = Number(id);
  }
  return Object.fromEntries(
    Object.keys(result)
      .sort()
      .map((id) => [id, result[id]]),
  );
}

const input = process.argv[2];
assert(
  input,
  "Pass --check or the path to a TMDB movie projection (see PLAYER-IDS.md)",
);
const ids = input === "--check" ? read(output) : generate(read(input));
const seen = new Set();
for (const [imdb, tmdb] of Object.entries(ids)) {
  assert(
    /^tt\d{7,}$/.test(imdb) && titles.has(imdb) && !excluded.has(imdb),
    imdb,
  );
  assert(Number.isSafeInteger(tmdb) && tmdb > 0 && !seen.has(tmdb), imdb);
  seen.add(tmdb);
}
for (const [imdb, tmdb] of Object.entries({
  ...reviewed,
  ...alternateStills,
  tt0081505: 694,
  tt0047478: 346,
})) {
  assert.equal(ids[imdb], tmdb, imdb);
}
for (const imdb of titles.keys()) {
  assert(excluded.has(imdb) || ids[imdb], "Missing ID: " + imdb);
}
if (input !== "--check")
  writeFileSync(output, JSON.stringify(ids, null, 2) + "\n");
console.log(
  seen.size + " unique TMDB movie IDs / " + titles.size + " IMDb IDs",
);
