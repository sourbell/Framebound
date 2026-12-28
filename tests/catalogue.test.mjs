import { test } from "node:test";
import assert from "node:assert/strict";
import catalog from "../public/catalog.json" with { type: "json" };
import { blank, filmKey, indexCatalog, library } from "../src/collection.js";
import { alternate, thumbnail } from "../src/artwork.js";
import { edition } from "../src/editions.js";
import { candidates, shuffle, showtime, tonightPool } from "../src/tonight.js";
import {
  browseCatalogue,
  coverArt,
  programFilm,
  makeCatalogue,
  metadata,
  posterRowStart,
  initialFacets,
  decadeOf,
  snapshots,
} from "../src/catalogue.js";

const index = indexCatalog(catalog);
const model = makeCatalogue(catalog, index);
const film = (n) => index.byNumber.get(n);
const empty = library(blank(), index);
const selected = (opts = {}, collection = empty) =>
  browseCatalogue(model, collection, opts);
const single = { ...initialFacets, unfold: true };

test("tonight only offers unique unseen works, respecting complete boxes and forthcoming editions", () => {
  const data = library(
    {
      ...blank(),
      local: [{ spine: 856, key: "trilogy", date: "2026-11-30" }],
      wishes: [857, 147],
    },
    index,
  );
  const pool = tonightPool(index, data, [], "2026-12-28");
  const keys = pool.map(({ film }) => filmKey(film));
  assert.equal(keys.length, new Set(keys).size);
  assert.ok(pool.every(({ film }) => !film.program && film.kind !== "set"));
  assert.ok(pool.every(({ film }) => film.parentSpine !== 1341));
  for (const spine of [856, 857, 858, 859]) assert.ok(!keys.includes(spine));
  assert.deepEqual(
    candidates(pool, "wishes", 97).map(({ film }) => film.spine),
    [147],
  );
  assert.equal(candidates(pool, "wishes", 96).length, 0);
  assert.equal(data.history.size, 1);
});

test("tonight opens on a new film without dropping the current one from wishes", () => {
  const current = { film: film(147), wished: true };
  const other = { film: film(2), wished: false };
  const deck = shuffle([current, other], 147);
  assert.deepEqual(deck, [other, current]);
  assert.deepEqual(candidates(deck, "wishes", 0), [current]);
  assert.deepEqual(shuffle([current], 147), [current]);
  assert.deepEqual(shuffle([], 147), []);
});

test("tonight keeps unknown lengths out of timed draws, and reports next-day screenings", () => {
  const pool = [{ minutes: 90 }, { minutes: 91 }, { minutes: undefined }];
  assert.deepEqual(candidates(pool, "all", 90), [pool[0]]);
  assert.deepEqual(candidates(pool, "all", 0), pool);
  assert.deepEqual(new Set(shuffle(pool)), new Set(pool));
  assert.deepEqual(showtime(new Date(2026, 11, 31, 23, 30), 97), {
    start: "23:30",
    finish: "次日 01:07",
  });
});

test("poster wall steps follow the visible order across rows and page boundaries", () => {
  const rows = selected();
  assert.equal(posterRowStart(rows, 1, 7), 0);
  assert.equal(posterRowStart(rows, 51, 7), 49);
  assert.equal(posterRowStart(rows, 147, 7), 140);
  assert.equal(posterRowStart(rows, 148, 7), 147);
  assert.equal(posterRowStart(rows, 148, 2), 146);
  assert.equal(posterRowStart(rows, 1301, 7, 1300), 1300);
  assert.equal(posterRowStart(rows, 1354, 7, 1300), 1349);
  const byRating = selected({ sort: "imdb", desc: true });
  assert.equal(posterRowStart(byRating, filmKey(byRating[52].film), 6), 48);
  assert.equal(posterRowStart(selected({ state: "套装" }), 147, 7), null);
});

test("unfolded poster walls include distinct artwork for every individual member", () => {
  const members = selected({ facets: single })
    .map((row) => row.film)
    .filter((film) => film.memberKey);
  const missing = members.filter((film) => !coverArt(film).cover);
  assert.deepEqual(
    missing.map((film) => film.title),
    [],
  );
  assert.equal(members.length, 405);
  assert.equal(
    new Set(members.map((f) => coverArt(f).cover)).size,
    members.length,
  );
  const axe = selected({ facets: single, query: "#1177" });
  assert.equal(axe.length, 5);
  for (const { film } of axe)
    assert.match(
      coverArt(film).cover,
      /^https:\/\/images\.criterion\.com\/films\/.+_large\.jpg$/,
    );
  const olympia = members.find((f) => f.title.startsWith("Olympia —"));
  assert.match(coverArt(olympia).cover, /sb3DQiotahTldp2PKfB0buzpSIE/);
  assert.equal(olympia.tmdb, undefined);
  assert.equal(olympia.imdb, undefined);
});

test("expanded programmes use each film's own cover, never the box artwork", () => {
  let numbered = 0,
    posters = 0,
    frames = 0,
    editions = 0;
  for (const box of catalog.filter((item) => item.program)) {
    for (const part of box.program) {
      const work = programFilm(index, part);
      assert.equal(filmKey(work), filmKey(part));
      const { cover, kind, local } = coverArt(work);
      assert.match(cover, /^https:\/\//, work.title);
      if (local)
        assert.match(local, /^\.\/art\/members\/[a-f0-9]+\.(webp|jpg|png)$/);
      assert.ok(coverArt(work, true).cover);
      if (part.spine) {
        if (
          [684, 873, 1044, 1142].includes(box.spine) &&
          ![685, 689].includes(part.spine)
        ) {
          assert.equal(kind, "电影海报", work.title);
          assert.match(cover, /^https:\/\/image\.tmdb\.org\/t\/p\/w342\//);
        } else {
          assert.equal(cover, edition(film(part.spine)).cover);
        }
        numbered++;
      } else if (metadata(work).poster) {
        assert.equal(
          cover,
          "https://image.tmdb.org/t/p/w342" + metadata(work).poster,
        );
        assert.equal(thumbnail(cover), cover);
        assert.equal(
          coverArt(work, true).cover,
          cover.replace("/w342/", "/w500/"),
        );
        assert.equal(
          alternate(cover, "cover"),
          cover.replace("image.tmdb.org", "media.themoviedb.org"),
        );
        posters++;
      } else if (kind === "影片静帧") {
        assert.equal(work.parentSpine, 100);
        frames++;
      } else if (kind === "电影海报") {
        assert.ok([100, 607, 900].includes(work.parentSpine));
        posters++;
      } else {
        assert.equal(work.parentSpine, 1177);
        assert.equal(
          thumbnail(cover),
          cover.replace("_large.jpg", "_small.jpg"),
        );
        editions++;
      }
      assert.notEqual(cover, edition(box).cover);
    }
  }
  assert.deepEqual(
    { numbered, posters, frames, editions },
    { numbered: 150, posters: 444, frames: 16, editions: 5 },
  );
  for (const n of [856, 1159]) {
    const images = film(n).program.map(
      (part) => coverArt(programFilm(index, part)).cover,
    );
    assert.ok(images.every(Boolean));
    assert.equal(new Set(images).size, 3);
  }
});

test("the catalogue is unchanged by sorting, filters or unpacking a box", () => {
  const before = catalog.map((f) => f.spine);
  const entries = selected();
  assert.equal(entries.length, 1354);
  assert.equal(selected({ state: "套装" }).length, 97);
  const all = selected({ facets: single });
  assert.equal(all.length, 1662);
  assert.equal(new Set(all.map((r) => filmKey(r.film))).size, 1662);
  assert.ok(all.every((r) => !r.film.program));
  assert.deepEqual(
    selected({ query: "#1159", facets: single }).map((r) => r.film.title),
    film(1159).program.map((m) => m.title),
  );
  assert.deepEqual(
    selected({ query: "#0856", facets: single }).map((r) => r.film.spine),
    [857, 858, 859],
  );
  assert.equal(selected({ query: "无间道三部曲", facets: single }).length, 3);
  assert.equal(selected({ query: "Before Sunrise" })[0].film.spine, 857);
  assert.deepEqual(
    selected({ desc: true }).map((r) => r.film.spine),
    before.toReversed(),
  );
  assert.deepEqual(
    catalog.map((f) => f.spine),
    before,
  );
});

test("film metadata remains available without scores; sets never aggregate ratings", () => {
  const love = metadata(film(147));
  assert.ok(
    love.countries.includes("中国香港") && love.countries.includes("法国"),
  );
  assert.equal(metadata(film(480)).imdb, undefined);
  assert.equal(metadata(film(1159)).douban, undefined);
  const trilogy = selected({ query: "#1159", facets: single });
  const unknown = metadata({ imdb: "tt0000000", rating: 5, tmdb: 10 });
  assert.equal(unknown.imdb, undefined);
  assert.equal(unknown.douban, undefined);
  assert.equal(new Set(trilogy.map((r) => metadata(r.film).poster)).size, 3);
  for (const [key, info] of model.info) {
    if (typeof key === "number")
      assert.ok(info.countries.length && info.genres.length, key);
    if (info.douban != null)
      assert.ok(info.doubanDate && info.doubanDate <= snapshots.douban);
    for (const score of [info.douban, info.imdb])
      if (score != null) assert.ok(score >= 1 && score <= 10);
  }
});

test("ascending and descending ratings sort numerically; missing entries stay last and ties are stable", () => {
  // Replace the entire score map so optional local data cannot affect this fixture.
  const member = filmKey(film(1159).program[0]);
  const info = new Map([
    [1, { imdb: 2, douban: 10 }],
    [2, { imdb: 10, douban: 2 }],
    [3, { imdb: 2 }],
    [member, { imdb: 4, douban: 4 }],
  ]);
  for (const [sort, desc, order] of [
    ["imdb", true, [2, member, 1, 3]],
    ["imdb", false, [1, 3, member, 2]],
    ["douban", true, [1, member, 2]],
    ["douban", false, [2, member, 1]],
  ]) {
    for (const facets of [initialFacets, single]) {
      const rows = browseCatalogue({ ...model, info }, empty, {
        sort,
        desc,
        facets,
      });
      const expected = order.filter((key) => facets.unfold || key !== member);
      assert.deepEqual(
        rows.slice(0, expected.length).map((r) => [filmKey(r.film), r.score]),
        expected.map((key) => [key, info.get(key)[sort]]),
      );
      assert.ok(rows.slice(expected.length).every((r) => r.score == null));
    }
  }
});

test("country, genre and release decade intersect on the same film even inside a box", () => {
  assert.equal(decadeOf(1999), "1990 年代");
  assert.equal(decadeOf(2000), "2000 年代");
  const facets = {
    ...single,
    country: "中国香港",
    genre: "犯罪",
    decade: "2000 年代",
  };
  assert.deepEqual(
    selected({ facets })
      .map((r) => r.film.title)
      .sort(),
    [
      "Infernal Affairs",
      "Infernal Affairs II",
      "Infernal Affairs III",
      "Kung Fu Hustle",
    ],
  );
  assert.equal(
    selected({ facets: { ...facets, unfold: false }, state: "套装" })[0]
      .candidates.length,
    3,
  );
  assert.deepEqual(
    selected({
      query: "#1159",
      facets: { ...facets, unfold: false, country: "中国大陆" },
    })[0].candidates.map((m) => m.title),
    ["Infernal Affairs III"],
  );
  assert.equal(
    selected({
      query: "无间道2",
      facets: { ...facets, unfold: false, country: "中国大陆" },
    }).length,
    0,
  );
  assert.equal(
    selected({
      query: "无间道3",
      facets: { ...facets, unfold: false, country: "中国大陆" },
    }).length,
    1,
  );
  assert.ok(
    selected({
      state: "想看",
      wishes: [147],
      facets: { ...initialFacets, country: "法国" },
    }).some((r) => r.film.spine === 147),
  );
});

test("release decade, recent rewatch and personal month are independent filters", () => {
  const collection = library(
    {
      ...blank(),
      synced: [
        { id: "1307106", title: "无间道2", date: "2010-02-07" },
        { id: "1307694", title: "无间道3", date: "2024-01-01" },
      ],
      local: [
        { spine: 147, date: "2004-04-02" },
        { spine: 147, date: "2025-02-22" },
        { spine: 2, date: "" },
      ],
    },
    index,
  );
  const opts = { sort: "watched", desc: true, facets: single, state: "已看" };
  const seen = selected(opts, collection);
  assert.deepEqual(
    seen.map((r) => r.latest),
    ["2025-02-22", "2024-01-01", "2010-02-07", null],
  );
  assert.deepEqual(
    selected({ ...opts, desc: false }, collection).map((r) => r.latest),
    ["2010-02-07", "2024-01-01", "2025-02-22", null],
  );
  assert.equal(
    selected(
      { ...opts, facets: { ...single, month: "2004-04", decade: "2000 年代" } },
      collection,
    )[0].latest,
    "2004-04-02",
  );
  const rows = selected(
    { ...opts, facets: { ...initialFacets, month: "2010-02" } },
    collection,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].film.spine, 1159);
  assert.equal(rows[0].count, 1);
  assert.equal(
    selected(
      {
        ...opts,
        query: "无间道2",
        facets: { ...initialFacets, month: "2024-01" },
      },
      collection,
    ).length,
    0,
  );
  assert.equal(
    selected(
      { ...opts, query: "无间道2", facets: initialFacets },
      collection,
    )[0].latest,
    "2010-02-07",
  );
  assert.equal(
    selected({ ...opts, state: "未看", query: "#1159" }, collection).length,
    1,
  );
});
