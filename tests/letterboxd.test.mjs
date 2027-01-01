import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import catalog from "../public/catalog.json" with { type: "json" };
import yearEnd from "../src/letterboxd-2026.json" with { type: "json" };
import { letterboxdPoll, letterboxdSource } from "../src/letterboxd.js";
import {
  blank,
  filmKey,
  filmRef,
  indexCatalog,
  library,
  memberViewing,
  normalize,
  shelfGroup,
} from "../src/collection.js";
import { playerLinks } from "../src/players.js";
import { createTranslator } from "../src/translations.js";
import { tonightPool } from "../src/tonight.js";
import { lastFilms } from "../src/lastFilm.js";

const shared = {
  path: "seven-samurai",
  id: "tt0047478",
  year: 1954,
  title: "Seven Samurai",
  cc: 2,
  key: 2,
  director: "Akira Kurosawa",
};
const independent = {
  path: "test-film",
  id: "tt99999998",
  year: 2025,
  title: "Test Film",
  key: "imdb:tt99999998",
  director: "Test Director",
  minutes: 132,
  identity: {
    zh: "测试电影",
    douban: "990000018",
    tmdb: 777771,
    imdb: "tt99999998",
  },
  facts: { genres: ["剧情"], countries: ["法国"] },
};
const { polls, pollIndex, filmLocations, filterPoll } =
  await import("../src/polls.js");
const { buildImprints } = await import("../tools/build-imprints.mjs");
const { personalArchive, validateArchive } =
  await import("../tools/letterboxd-local.mjs");
const { makeCatalogue, browseCatalogue, coverArt } =
  await import("../src/catalogue.js");
const { directorIndex } = await import("../src/directors.js");
const { imprintTarget } = await import("../src/imprintTarget.js");
const cc = indexCatalog(catalog);
const list = pollIndex(polls[letterboxdSource], cc);
const directors = directorIndex(cc);
const union = directors.index;

test("portable builds share the factual list without the personal score overlay", () => {
  for (const mode of ["production", "development", "family", "userscript"])
    assert.deepEqual(personalArchive(mode), {});
  assert.throws(() => validateArchive([shared]), /Incomplete/);
  assert.throws(() => validateArchive(Array(500).fill(shared)), /Duplicate/);
  for (const film of yearEnd) {
    assert(
      Object.keys(film.facts ?? {}).every((k) =>
        ["countries", "genres"].includes(k),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(film),
      /"(?:imdbDate|doubanDate|rating|ratings|score|note|synced|account|review|description)":/,
    );
  }
});

test("rank changes and reversals preserve a single work, its wishes and rewatch notes", () => {
  const data = {
    ...blank(),
    synced: [{ id: "1295399", title: "七武士", date: "2022-03-02" }],
    local: [
      { key: "rw", spine: 2, note: "昨天又看了一次", date: "2023-02-02" },
    ],
    syncedWishes: [
      {
        id: independent.identity.douban,
        title: "测试电影",
        date: "2024-04-03",
      },
    ],
  };
  for (const entries of [
    [shared, independent],
    [independent, shared],
  ]) {
    const shelf = pollIndex(letterboxdPoll(entries), cc);
    const history = library(data, shelf);
    assert.equal(history.history.size, 1);
    assert.equal(history.records.length, 2);
    assert.equal(
      memberViewing(shelf.byNumber.get(2), history).note,
      data.local[0].note,
    );
    assert.deepEqual(history.wishes, [independent.key]);
    assert.equal(tonightPool(shelf, history, [])[0].minutes, 132);
    assert.equal(shelf.films[0].poll.rank, 1);
    assert.equal(
      shelf.byNumber.get(2).poll.url,
      "https://letterboxd.com/film/seven-samurai/",
    );
  }
});

test("the fifth imprint column and deep links point to actual works", () => {
  const imprints = buildImprints(catalog);
  for (const f of list.films) {
    if (!f.douban) continue;
    assert.equal(imprints[f.douban][4], f.poll.rank);
    const target = imprintTarget(
      "#subject/" + f.douban + "/" + letterboxdSource,
      "criterion",
      union,
    );
    assert.equal(target.source, letterboxdSource);
    assert.equal(filmKey(union.byId.get(target.id)), filmKey(f));
    assert.deepEqual(filmRef(list.byId.get(target.id)), filmRef(f));
  }
  assert.equal(
    imprintTarget("#subject/1295399/letterboxd-2026/next", "criterion", union),
    undefined,
  );
  assert.equal(
    filmLocations(list.byNumber.get(2)).filter((l) => l.target != null).length,
    5,
  );
});

test("exclusive filter excludes overlaps and keeps personal watch state", () => {
  const model = makeCatalogue(list.films, list);
  const only = list.films.find(
    (f) => model.locations.get(filmKey(f)).length === 1 && f.douban,
  );
  const history = library(
    {
      ...blank(),
      synced: [{ id: only.douban, title: only.title, date: "2026-08-01" }],
    },
    list,
  );
  const facets = { exclusive: true };
  const rows = browseCatalogue(model, history, { facets });
  assert(
    rows.length > 0 &&
      rows.every((r) => model.locations.get(filmKey(r.film)).length === 1),
  );
  assert.deepEqual(
    browseCatalogue(model, history, { facets, state: "已看" }).map((r) =>
      filmKey(r.film),
    ),
    [filmKey(only)],
  );
  assert.equal(rows.length, 179);
  assert.equal(
    browseCatalogue(model, history, {
      intersection: [
        "criterion",
        "bfi-2022-critics",
        "bfi-2022-directors",
        "tspdt-1000",
      ],
    }).length,
    48,
  );
});

test("alternate credits keep one programme and one completion plan without polluting film titles", () => {
  for (const [count, ...names] of [
    [6, "宫崎骏", "宮崎駿", "Hayao Miyazaki"],
    [4, "王家卫", "王家衛", "Wong Kar Wai"],
    [3, "奉俊昊", "봉준호", "Bong Joon-ho"],
    [6, "小林正树", "Masaki Kobayashi"],
  ]) {
    const films = filterPoll(list.films, {}, { query: names[0] });
    assert.equal(films.length, count);
    for (const query of names) {
      assert.deepEqual(
        filterPoll(list.films, {}, { query }).map(filmKey),
        films.map(filmKey),
      );
      assert(!list.byName.has(normalize(query)));
    }
    const people = new Set(
      films.flatMap((f) => directors.byFilm.get(filmKey(f))),
    );
    assert.equal(people.size, 1);
    const data = {
      ...blank(),
      synced: films
        .slice(1)
        .map((f) => ({ id: f.douban, title: f.zh, date: "2026-10-10" })),
    };
    const plans = lastFilms(list.films, list, library(data, list)).filter(
      (p) => p.kind === "director",
    );
    assert.deepEqual(
      plans.map((p) => [p.label, p.watched, p.total]),
      [[names[0], count - 1, count]],
    );
  }
  const joint = list.films.find((f) => f.poll.slug === "the-red-shoes");
  assert.equal(directors.byFilm.get(filmKey(joint)).length, 2);
});

test("public 2026 archive: complete order, artwork, players, facets and individual box members", () => {
  validateArchive(yearEnd);
  const source = new URL(
    "../private/letterboxd/source-2026.json",
    import.meta.url,
  );
  const original =
    !process.env.FRAMEBOUND_TEST_FIXTURES_ONLY &&
    existsSync(source) &&
    JSON.parse(readFileSync(source, "utf8"));
  assert.equal(list.byId.size, 499);
  assert.equal(new Set(list.films.map(filmKey)).size, 500);
  const en = createTranslator("en");
  const model = makeCatalogue(list.films, list);
  assert.deepEqual(
    Object.values(Object.groupBy(list.films, shelfGroup)).map(
      (group) => group.length,
    ),
    Array(10).fill(50),
  );
  for (const [i, f] of list.films.entries()) {
    assert.equal(f.poll.rank, i + 1);
    assert.match(f.poll.url, /^https:\/\/letterboxd\.com\/film\/[a-z0-9-]+\/$/);
    assert.ok(coverArt(f).cover && f.poll.still && f.zh && f.director, f.title);
    const links = playerLinks(f).filter(
      (l) => l.player === "Rex" || l.player === "EplayerX",
    );
    assert.equal(links.length, 2);
    if (original) {
      assert.equal(new URL(f.poll.url).pathname, original[i].clean_title);
      for (const link of links)
        assert.equal(
          new URL(link.href).searchParams.get("id"),
          String(original[i].id),
        );
    }
    const info = model.info.get(filmKey(f));
    for (const name of [...info.countries, ...info.genres])
      assert.doesNotMatch(en(name), /\p{Script=Han}/u);
  }
  const first = list.byId.get("1298561"),
    third = list.byId.get("1441039");
  assert.equal(first.parentSpine, 480);
  assert.equal(third.parentSpine, 480);
  const history = library(
    {
      ...blank(),
      synced: [{ id: first.douban, title: first.title, date: "2026-03-03" }],
    },
    list,
  );
  assert(!memberViewing(third, history));
  assert.equal(list.byId.get("1292981").spine, 229);
  assert.equal(list.byId.get("1292981").tmdb, 133919);
  assert.equal(list.films.find((f) => !f.douban).imdb, "tt6878038");
});
