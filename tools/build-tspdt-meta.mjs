// node tools/build-tspdt-meta.mjs TMDB_movie_dataset_v11.csv map.json
// node tools/build-tspdt-meta.mjs --check
// Use the same TMDB v11, PtGen and MovieLens Douban snapshots as tools/CATALOG.md.
// TSPDT's IMDb link, not a title, identifies each candidate. CC and BFI works
// already carry their own reviewed titles and artwork and are not duplicated.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import catalog from "../public/catalog.json" with { type: "json" };
import bfi from "./bfi-identities.json" with { type: "json" };
import ranks from "./tspdt-2026.json" with { type: "json" };
import { indexCatalog } from "../src/collection.js";
import { imdbId } from "../src/artwork.js";
import {
  countries,
  genres,
  isPoster,
  translate,
  unique,
} from "./category-projection.mjs";

const output = new URL("../src/tspdt-meta.json", import.meta.url);
const stillsFile = new URL("../src/tspdt-stills.json", import.meta.url);
const cc = indexCatalog(catalog);
const members = new Map(
  [...cc.members.values()].filter((f) => f.tmdb).map((f) => [f.imdb, f.tmdb]),
);
const rankedMembers = ranks.map((r) => r[1]).filter((id) => members.has(id));
const shared = new Set([
  ...[...catalog, ...cc.members.values()].map((f) => f.imdb ?? imdbId(f)),
  ...Object.values(bfi).map((f) => f.imdb),
  // Olympia is the entire film on TSPDT. Its IMDb link is for Part One only.
  "tt0030522",
]);
const works = new Map(
  ranks.filter(([, id]) => !shared.has(id)).map((row) => [row[1], row]),
);
const regions = {
  ...countries,
  Bulgaria: "保加利亚",
  "Bosnia and Herzegovina": "波斯尼亚和黑塞哥维那",
  Mali: "马里",
  Israel: "以色列",
};

// Avoid substituting the television ID for the 262-minute Doomed Love cut.
// Neither work has a verified TMDB movie entry in this snapshot.
const withoutMovie = {
  tt0087400: { countries: ["西德"], genres: ["剧情", "历史"] },
  tt9249616: { countries: ["葡萄牙"], genres: ["剧情", "爱情"] },
};
const manual = {
  tt0097108: { zh: "厨师、大盗、他的太太和她的情人", douban: "1304582" },
  // MovieLens Douban spider.json: one matching subject with year 1963.
  tt0054880: { zh: "热血造物", douban: "1466416" },
  tt0204700: { zh: "日烦夜烦", douban: "1303378" },
  tt0138758: {
    zh: "萝丝·霍巴特",
    aliases: ["玫瑰霍巴特", "罗丝·霍巴德"],
    douban: "2266216",
  },
  // The TSPDT 272-minute feature is Douban 3082472 (now tt20259142).
  // 3103417 refers to the six 54-minute TV episodes, not this cut.
  tt1236371: { zh: "秘境里斯本", douban: "3082472", imdb: "tt20259142" },
  // Douban redirects 30419770 to 30276449, the 808-minute full film.
  tt9047474: { zh: "花", douban: "30276449" },
  // Douban 3012443 (tt0077159) is the six-episode broadcast, not a sync ID.
  tt9249616: {
    zh: "被咒之爱",
    doubanRelated: { id: "3012443", label: "电视版" },
  },
};
// The same verified movie has different premiere/release dates on the two lists.
const releaseYears = {
  tt0058555: 1969,
  tt0066904: 1971,
  tt0257497: 2003,
  tt0076341: 1979,
};

function movieRows(path) {
  // Project the quoted/multiline CSV using the same parser as category-projection.
  const projected = execFileSync(
    "python3",
    [
      "-c",
      `
import csv, json, sys
wanted = set(json.loads(sys.argv[1]))
with open(sys.argv[2], encoding='utf-8-sig', newline='') as stream:
    reader = csv.reader(stream, strict=True)
    header = next(reader)
    columns = [header.index(name) for name in (
        'imdb_id', 'id', 'release_date', 'poster_path', 'backdrop_path', 'production_countries', 'genres', 'runtime')]
    print(json.dumps([[row[i] for i in columns] for row in reader if row and row[columns[0]] in wanted]))
`,
      JSON.stringify([...works.keys(), ...rankedMembers]),
      path,
    ],
    { encoding: "utf8" },
  );
  const movies = new Map();
  const stills = {};
  for (const [
    id,
    movie,
    date,
    poster,
    backdrop,
    region,
    genre,
    runtime,
  ] of JSON.parse(projected)) {
    if (members.has(id)) {
      if (+movie === members.get(id) && isPoster(backdrop))
        stills[id] = backdrop;
      continue;
    }
    assert(
      !withoutMovie[id] && !movies.has(id),
      "Review ambiguous movie " + id,
    );
    // The older TMDB file uses the former IMDb link for the film cut.
    if (id === "tt1236371") assert(movie === "57403" && +runtime === 267);
    const year = +date.slice(0, 4);
    assert(
      Math.abs(works.get(id)[4] - year) <= 1 || releaseYears[id] === year,
      "Review release " + id,
    );
    movies.set(id, {
      tmdb: +movie,
      poster,
      ...(backdrop ? { backdrop } : {}),
      countries: unique(translate(region, regions)),
      genres: unique(translate(genre, genres)),
    });
  }
  return { movies, stills };
}

function generate(csv, map) {
  const subjects = new Map();
  for (const { imdbid: id, dbid, name, year } of JSON.parse(
    readFileSync(map, "utf8"),
  )) {
    if (!works.has(id) || manual[id]) continue;
    assert(
      !subjects.has(id) && Math.abs(works.get(id)[4] - Number(year)) <= 1,
      "Review subject " + id,
    );
    subjects.set(id, { zh: name.trim(), douban: String(dbid) });
  }
  const { movies, stills } = movieRows(csv);
  const data = Object.fromEntries(
    [...works.keys()].sort().map((id) => [
      id,
      {
        ...(manual[id] ?? subjects.get(id)),
        ...(withoutMovie[id] ?? movies.get(id)),
      },
    ]),
  );
  return { data, stills };
}

function check(data) {
  assert.deepEqual(Object.keys(data).sort(), [...works.keys()].sort());
  const entries = Object.values(data);
  for (const [id, film] of Object.entries(data)) {
    assert(
      film.zh && /\p{Script=Han}/u.test(film.zh),
      "Missing Chinese title " + id,
    );
    assert(film.countries.length && film.genres.length, id);
    assert.equal(film.imdb, manual[id]?.imdb, "Unexpected IMDb override " + id);
    if (manual[id]) {
      assert.equal(film.douban, manual[id].douban, id);
      assert.deepEqual(film.doubanRelated, manual[id].doubanRelated, id);
      assert.deepEqual(film.aliases, manual[id].aliases, id);
    }
    if (film.douban) assert.match(film.douban, /^\d+$/);
    else
      assert(
        manual[id] && !manual[id].douban,
        "Unexpected missing Douban match " + id,
      );
    if (withoutMovie[id]) assert(!film.tmdb && !film.poster && !film.backdrop);
    else {
      assert(Number.isSafeInteger(film.tmdb) && film.tmdb > 0, id);
      assert(isPoster(film.poster), id);
      if (film.backdrop) assert(isPoster(film.backdrop), id);
    }
  }
  const totals = { titles: entries.length };
  for (const field of ["douban", "tmdb", "poster", "backdrop"]) {
    const values = entries.map((f) => f[field]).filter(Boolean);
    assert.equal(new Set(values).size, values.length, "Duplicate " + field);
    totals[field] = values.length;
  }
  console.log(totals);
}

const [, , arg, crosswalk] = process.argv;
assert(
  arg === "--check" || (arg && crosswalk),
  "Pass the TMDB CSV and PtGen map, or --check",
);
const { data, stills } =
  arg === "--check"
    ? {
        data: JSON.parse(readFileSync(output, "utf8")),
        stills: JSON.parse(readFileSync(stillsFile, "utf8")),
      }
    : generate(arg, crosswalk);
check(data);
for (const [id, path] of Object.entries(stills))
  assert(rankedMembers.includes(id) && isPoster(path), id);
console.log("Verified programme stills:", Object.keys(stills).length);
if (arg !== "--check") {
  writeFileSync(output, JSON.stringify(data) + "\n");
  writeFileSync(stillsFile, JSON.stringify(stills, null, 2) + "\n");
}
