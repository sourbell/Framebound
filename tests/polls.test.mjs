import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../public/catalog.json" with { type: "json" };
import {
  adjacentSpine,
  blank,
  editionLabel,
  filmFor,
  filmKey,
  filmRef,
  indexCatalog,
  library,
  memberViewing,
  match,
  rangeLabel,
  rangeSelection,
  shelfGroup,
} from "../src/collection.js";
import {
  browseCatalogue,
  coverArt,
  makeCatalogue,
  metadata,
  posterRowStart,
  shelfPage,
} from "../src/catalogue.js";
import { titleLogo } from "../src/artwork.js";
import { subjectFor } from "../src/synopsis.js";
import { writeTarget } from "../src/doubanSync.js";
import { playerLinks } from "../src/players.js";
import { polls, pollIndex, filterPoll, filmLocations } from "../src/polls.js";
import { lastFilms } from "../src/lastFilm.js";
import { buildImprints } from "../tools/build-imprints.mjs";

const cc = indexCatalog(catalog);
const critics = polls["bfi-2022-critics"];
const poll = pollIndex(critics, cc);
const { films } = poll;
const byTitle = (t) => films.find((f) => f.poll.title === t);
const love = byTitle("In the Mood for Love");
const vertigo = byTitle("Vertigo");
const jetee = byTitle("La Jetée");
const row = (f, date = "2023-01-01") => ({ id: f.douban, title: f.zh, date });
const db = { ...blank(), synced: [row(love), row(vertigo), row(jetee)] };
const directors = polls["bfi-2022-directors"];
const directorsIndex = pollIndex(directors, cc);
const thousand = pollIndex(polls["tspdt-1000"], cc);
const yearEnd = pollIndex(polls["letterboxd-2026"], cc);

test("帧藏印记 use exact Douban subjects, canonical boxes and published ties", () => {
  const imprints = buildImprints(catalog);
  assert.deepEqual(imprints["1291557"], [147, 5, -9, 17, 92]); // 花样年华
  for (const id of ["1307914", "1307106", "1307694"])
    assert.deepEqual(imprints[id], [-1159, 0, 0, 0, 0]); // 无间道三部曲
  assert.deepEqual(imprints["1306626"], [-387, -67, -35, 94, 0]); // 堤
  assert.deepEqual(imprints["1297294"], [0, 2, -6, 2, 316]); // 迷魂记
  assert.deepEqual(imprints["1292348"], [0, 0, 0, 1000, 0]); // 洛城机密
  for (const id of ["1309215", "3012443", "1297424", "1299633"])
    assert.equal(imprints[id], undefined);

  const lists = [cc, poll, directorsIndex, thousand, yearEnd];
  const ids = new Set(lists.flatMap((index) => [...index.byId.keys()]));
  assert.equal(Object.keys(imprints).length, ids.size);
  for (const id of ids) {
    const row = imprints[id];
    assert.ok(row?.length === lists.length && row.every(Number.isInteger), id);
    for (const [i, index] of lists.entries()) {
      const film = index.byId.get(id);
      if (!film) assert.equal(row[i], 0, id);
      else if (!i) assert.equal(row[i], film.spine ?? -film.parentSpine, id);
      else {
        assert.equal(Math.abs(row[i]), film.poll.rank, id);
        assert.equal(row[i] < 0, film.poll.tied, id);
      }
    }
  }
});

test("帧藏印记 omit ambiguous subjects, boxes and invalid IDs", () => {
  const imprints = buildImprints([
    ...catalog,
    // A second work claiming this ID must suppress it even across all polls.
    { spine: 9001, title: "Another film", douban: "1291557" },
    { spine: 9002, title: "Box", kind: "set", douban: "999998" },
    { spine: 9003, title: "Invalid", douban: "999999/path" },
  ]);
  for (const id of ["1291557", "999998", "999999/path"])
    assert.equal(imprints[id], undefined);
});

// Synthetic scores for the first three works; never rely on a local snapshot.
function pollWithScores(index) {
  const model = makeCatalogue(index.films, index);
  const scores = [
    { imdb: 1, douban: 10 },
    { imdb: 10, douban: 2 },
    { imdb: 10, douban: 4 },
  ];
  index.films.forEach((film, i) => {
    const info = model.info.get(filmKey(film));
    info.imdb = scores[i]?.imdb;
    info.douban = scores[i]?.douban;
  });
  return model;
}

test("TSPDT 2026: complete ranked sequence, full shelves and independently verified metadata", () => {
  const { films } = thousand;
  assert.equal(films.length, 1000);
  assert.equal(new Set(films.map(filmKey)).size, 1000);
  assert.equal(new Set(films.map((f) => f.poll.still)).size, 1000);
  assert.equal(thousand.byId.size, 997);
  assert.equal(films[0].title, "Citizen Kane");
  assert.equal(films.at(-1).zh, "洛城机密");
  for (const [i, film] of films.entries()) {
    assert.equal(film.poll.rank, i + 1);
    assert.equal(shelfGroup(film), Math.floor(i / 50));
    assert.equal(filmFor(thousand, filmRef(film)), film);
    assert.ok(film.zh && film.poll.director && film.poll.year);
    assert.match(film.poll.still, /^https:\/\//);
    assert.match(coverArt(film).color, /^#[a-f\d]{6}$/i);
    const meta = metadata(film);
    assert.ok(meta.countries.length && meta.genres.length);
    if (film.douban) assert.equal(match(row(film), thousand), film);
  }
  assert.equal(
    new Set(films.map((f) => coverArt(f).cover).filter(Boolean)).size,
    998,
  );
  // The complete Olympia must not inherit a score from a single instalment.
  assert.equal(metadata(films[987]).imdb, undefined);
  assert.equal(metadata(films[987]).douban, undefined);
  const collection = library(db, thousand);
  const find = (options) => filterPoll(films, collection, options);
  assert.equal(find({ cc: true }).length, 491);
  assert.equal(find({ cc: true, top: 100 }).length, 67);
  assert.deepEqual(find({ query: "1000" }), [films.at(-1)]);
  assert.deepEqual(find({ query: "#147" }), [films[16]]);
  assert.ok(find({ query: "1997" }).includes(films.at(-1)));
  assert.equal(find({ query: "花样年华" })[0].poll.rank, 17);
  const model = pollWithScores(thousand);
  const sorted = browseCatalogue(model, collection, {
    sort: "imdb",
    desc: true,
  });
  assert.equal(sorted.length, 1000);
  assert.deepEqual(
    sorted.slice(0, 3).map((r) => r.film.poll.rank),
    [2, 3, 1],
  );
  assert.ok(sorted.slice(3).every((r) => r.score == null));
});

test("direct Douban subjects in each poll identify exactly one work and edition", () => {
  const at = (rank) => thousand.films[rank - 1];
  assert.equal(directorsIndex.byId.size, 104);
  assert.deepEqual(
    poll.films.filter((f) => !f.douban).map((f) => f.title),
    ["West of the Tracks"],
  );
  assert.deepEqual(
    thousand.films.filter((f) => !f.douban).map((f) => f.poll.rank),
    [342, 968, 988],
  );
  const subjects = new Map();
  for (const film of [
    ...poll.films,
    ...directorsIndex.films,
    ...thousand.films,
  ]) {
    if (!film.douban) continue;
    const id = film.douban;
    assert.match(id, /^[1-9]\d+$/);
    if (subjects.has(id)) assert.equal(subjects.get(id), filmKey(film));
    subjects.set(id, filmKey(film));
  }
  const data = blank();
  const collection = library(data, thousand);
  for (const [rank, id] of [
    [771, "1304582"],
    [804, "1303378"],
    [840, "2266216"],
    [937, "30276449"],
  ]) {
    assert.equal(at(rank).douban, id);
    assert.equal(writeTarget(data, collection, at(rank)), id);
    assert.equal(match({ id }, thousand), at(rank));
  }
  assert.equal(at(968).doubanRelated?.id, "3012443");
  assert.deepEqual(at(988).doubanParts, ["1297424", "1299633"]);
  for (const [rank, id] of [
    [342, "1309215"],
    [968, "3012443"],
    [988, "1297424"],
  ]) {
    const film = at(rank);
    const record = { id, title: film.zh, year: film.year, date: "2026-01-10" };
    assert.equal(match(record, thousand), null);
    const personal = {
      ...data,
      synced: [record],
      bindings: { [id]: filmKey(film) },
    };
    const bound = library(personal, thousand);
    assert.equal(memberViewing(film, bound).id, id);
    assert.equal(writeTarget(personal, bound, film), undefined);
    assert.equal(subjectFor(film, bound.matched, personal.bindings), undefined);
  }
});

test("TSPDT shares the original diary keys, not ranking positions or instalments", () => {
  const at = (n) => thousand.films[n - 1];
  for (const index of [poll, directorsIndex]) {
    for (const f of index.films) {
      const counterpart = filmFor(thousand, filmRef(f));
      assert.equal(filmKey(counterpart), filmKey(f));
      assert.equal(counterpart.douban, f.douban);
    }
  }
  const data = {
    ...db,
    local: [
      { ...filmRef(vertigo), date: "2026-02-03", note: "绿色" },
      { ...filmRef(at(1000)), date: "2026-04-21", note: "洛杉矶" },
    ],
    wishes: [filmKey(at(123)), filmKey(at(96))],
  };
  const list = library(data, thousand);
  assert.equal(list.records.length, 5);
  assert.equal(memberViewing(at(2), list).note, "绿色");
  assert.equal(memberViewing(at(17), list).id, love.douban);
  assert.equal(memberViewing(at(94), list).id, jetee.douban);
  assert.equal(memberViewing(at(1000), list).note, "洛杉矶");
  assert.deepEqual(list.wishes, data.wishes);
  assert.deepEqual(library(data, cc).wishes, [filmKey(at(96))]);
  assert.equal(at(881).douban, "3082472");
  assert.equal(at(881).imdb, "tt20259142");
  assert.equal(at(988).parentSpine, 900);
  assert.equal(at(988).douban, undefined);
  assert.equal(at(988).imdb, undefined);
  for (const n of [925, 968, 988]) {
    assert.equal(at(n).tmdb, undefined);
    assert.ok(playerLinks(at(n)).every((l) => !l.href.includes("tmdb")));
  }
  assert.equal(at(1000).memberKey, "imdb:tt0119488");
  assert.equal(playerLinks(at(1000))[0].player, "EplayerX");
});

test("completion plans share a diary, not director totals or ranks, across the four polls", () => {
  const happy = byTitle("Happy Together");
  const data = {
    ...blank(),
    synced: [row(love), row(byTitle("CHUNGKING EXPRESS"))],
    local: [{ ...filmRef(love), key: "rewatch", date: "2025-02-03" }],
    wishes: [filmKey(happy)],
  };
  const plans = (index) => lastFilms(catalog, index, library(data, index));
  const criticsPlans = plans(poll);
  assert.equal(criticsPlans.length, 1);
  const [group] = criticsPlans;
  assert.equal(group.kind, "director");
  assert.equal(group.watched, 2);
  assert.deepEqual(
    group.items.map(({ film, seen }) => [film.poll.rank, seen]),
    [
      [5, true],
      [88, true],
      [225, false],
    ],
  );
  assert.equal(group.items[0].entry.key, "rewatch");
  assert.equal(group.remaining[0].film, happy);
  assert.deepEqual(plans(directorsIndex), []); // Only one Wong film, already seen.
  assert.deepEqual(plans(thousand), []); // 2/4 is not past halfway.
  assert.deepEqual(plans(yearEnd), []);
  data.synced.push(row(happy));
  assert.deepEqual(plans(poll), []); // 3/3 is complete.
  const tspdtPlans = plans(thousand);
  assert.equal(tspdtPlans.length, 1);
  const [tspdt] = tspdtPlans;
  assert.equal(tspdt.kind, "director");
  assert.equal(tspdt.watched, 3);
  assert.deepEqual(
    tspdt.items.map(({ film }) => film.poll.rank),
    [17, 161, 304, 435],
  );
  assert.equal(tspdt.remaining[0].film.poll.title, "Days of Being Wild");
  const [letterboxd] = plans(yearEnd);
  assert.equal(letterboxd.watched, 3);
  assert.deepEqual(
    letterboxd.items.map(({ film }) => film.poll.rank),
    [92, 210, 319, 464],
  );
  assert.equal(letterboxd.remaining[0].film.poll.title, "Fallen Angels");
});

test("completion milestones count all tied titles, without repeating Top 50 as a shelf", () => {
  for (const [index, totals] of [
    [poll, [10, 26, 51, 100]],
    [directorsIndex, [11, 25, 51, 104]],
    [thousand, [10, 50, 100, 250]],
  ]) {
    // Leave just Vertigo (a non-CC work on all three lists) unwatched.
    const data = {
      ...blank(),
      local: index.films
        .filter((film) => filmKey(film) !== filmKey(vertigo))
        .map((film) => ({ ...filmRef(film), date: "2024-01-02" })),
    };
    const plans = lastFilms(catalog, index, library(data, index));
    assert.ok(!plans.some((g) => g.kind === "range"));
    const milestones = plans.filter((g) => g.kind === "milestone").reverse();
    const limits = index === thousand ? [10, 50, 100, 250] : [10, 25, 50, 100];
    assert.deepEqual(
      milestones.map((g) => g.label),
      limits.map((n) => "Top " + n),
    );
    assert.deepEqual(
      milestones.map((g) => g.total),
      totals,
    );
    for (const group of milestones) {
      assert.equal(group.watched, group.total - 1);
      assert.equal(group.remaining.length, 1);
      assert.equal(group.remaining[0].film, index.byId.get(vertigo.douban));
      assert.deepEqual(
        group.items.map((item) => filmKey(item.film)),
        index.films.slice(0, group.total).map(filmKey),
      );
    }
  }
});

test("a mostly watched second shelf is not a plan or a Top 100 milestone", () => {
  const data = {
    ...blank(),
    local: directorsIndex.films
      .slice(51, 78)
      .map((film) => ({ ...filmRef(film), date: "2024-01-02" })),
  };
  const plans = lastFilms(
    catalog,
    directorsIndex,
    library(data, directorsIndex),
  );
  assert.ok(plans.every((g) => g.kind === "director"));
});

test("catalogue shelf boundaries include every tied work on both BFI lists", () => {
  for (const { films } of [poll, directorsIndex]) {
    const rows = films.map((film) => ({ film }));
    const groups = new Set(films.map(shelfGroup));
    for (const group of groups) {
      const expected = films.filter((film) => shelfGroup(film) === group);
      const { start, limit } = shelfPage(rows, filmKey(expected.at(-1)));
      assert.deepEqual(films.slice(start, start + limit), expected);
    }
  }
});

test("adjacent tied BFI titles can select different rows of posters", () => {
  const rows = directorsIndex.films.map((film) => ({ film }));
  assert.equal(rows[3].film.poll.rank, rows[4].film.poll.rank);
  assert.equal(posterRowStart(rows, filmKey(rows[3].film), 4), 0);
  assert.equal(posterRowStart(rows, filmKey(rows[4].film), 4), 4);
});

test("film detail destinations resolve the same work from each shelf, even at a tied rank", () => {
  const indexes = {
    "bfi-2022-critics": poll,
    "bfi-2022-directors": directorsIndex,
    "tspdt-1000": thousand,
    "letterboxd-2026": yearEnd,
  };
  const lookup = Object.fromEntries(
    Object.entries(indexes).map(([source, index]) => [
      source,
      new Map(index.films.map((f) => [filmKey(f), f])),
    ]),
  );
  for (const film of [
    ...catalog,
    ...cc.members.values(),
    ...films,
    ...directorsIndex.films,
    ...thousand.films,
    ...yearEnd.films,
  ]) {
    const [criterion, ...ranked] = filmLocations(film);
    assert.equal(criterion.source, "criterion");
    assert.equal(criterion.target, film.spine ?? film.parentSpine);
    if (criterion.target != null) assert.ok(cc.byNumber.has(criterion.target));
    if (film.program) {
      assert.equal(ranked.length, 0);
      continue;
    }
    assert.deepEqual(
      ranked.map((r) => r.source),
      Object.keys(indexes),
    );
    for (const { source, row, target } of ranked) {
      const expected = lookup[source].get(filmKey(film));
      assert.equal(target, expected && filmKey(expected));
      assert.equal(row?.id, expected?.poll.id);
      assert.equal(row?.rank, expected?.poll.rank);
      assert.equal(row?.tied, expected?.poll.tied);
    }
  }
});

test("detail links distinguish missing editions, one-poll films, and siblings on the same disc", () => {
  const positions = (film) => {
    const [edition, ...ranked] = filmLocations(film);
    return [
      edition.target,
      ...ranked.map(({ row }) => row && (row.tied ? "=" : "") + row.rank),
    ];
  };
  assert.deepEqual(positions(cc.byNumber.get(147)), [
    147,
    "5",
    "=9",
    "17",
    "92",
  ]);
  assert.deepEqual(positions(vertigo), [undefined, "2", "=6", "2", "316"]);
  assert.deepEqual(positions(cc.byNumber.get(219)), [
    219,
    undefined,
    "=38",
    "75",
    "448",
  ]);
  assert.deepEqual(positions(byTitle("Rear Window")), [
    undefined,
    "=38",
    undefined,
    "40",
    "104",
  ]);
  assert.deepEqual(positions(cc.byNumber.get(387)), [387]);
  assert.deepEqual(positions(jetee), [387, "=67", "=35", "94", undefined]);
  assert.deepEqual(positions(byTitle("Sans soleil")), [
    387,
    "59",
    "=72",
    "96",
    undefined,
  ]);
});

test("intersections are symmetric and count single works, not editions or tied ranks", () => {
  const indexes = {
    criterion: cc,
    "bfi-2022-critics": poll,
    "bfi-2022-directors": directorsIndex,
    "tspdt-1000": thousand,
    "letterboxd-2026": yearEnd,
  };
  const [c, critics, directors, t, lb] = Object.keys(indexes);
  const browse = {};
  for (const [id, index] of Object.entries(indexes)) {
    const model = makeCatalogue(index.films ?? catalog, index);
    const collection = library(blank(), index);
    browse[id] = (intersection) =>
      browseCatalogue(model, collection, { intersection });
  }
  for (const [count, ...sources] of [
    [157, c, critics],
    [76, c, directors],
    [491, c, t],
    [93, critics, directors],
    [264, critics, t],
    [104, directors, t],
    [69, c, critics, directors, t],
    [48, c, critics, directors, t, lb],
    [194, c, lb],
    [127, critics, lb],
    [70, directors, lb],
    [288, t, lb],
  ]) {
    let expected;
    for (const base of sources) {
      const rows = browse[base](sources.filter((id) => id !== base));
      assert.equal(rows.length, count);
      const keys = new Set(rows.map(({ film }) => filmKey(film)));
      assert.equal(keys.size, count);
      expected ??= keys;
      assert.deepEqual(keys, expected);
    }
  }
  assert.equal(browse[c]([]).length, catalog.length);
  // The theatrical cut has its own playback ID, but shares the verified
  // CC #229 viewing key with the longer cut. All other IDs match directly.
  const overlapping = yearEnd.films.filter((f) =>
    thousand.films.some((other) => other.poll.id === f.poll.id),
  );
  assert.equal(overlapping.length, 287);
  assert.deepEqual(
    browse[lb]([t])
      .filter(({ film }) => !overlapping.includes(film))
      .map(({ film }) => filmKey(film)),
    [229],
  );
  const pair = browse[c]([critics]);
  const ranks = pair.find(({ film }) => film.spine === 147).locations;
  assert.deepEqual(ranks, filmLocations(love));
  assert.equal(ranks[2].row.tied, true);
  assert.equal(ranks[2].row.rank, 9);
});

test("intersections preserve box siblings, personal filters and the base poll's order", () => {
  const model = makeCatalogue(catalog, cc);
  const other = byTitle("Sans soleil");
  const collection = library({ ...db, wishes: [filmKey(other)] }, cc);
  const find = (options) =>
    browseCatalogue(model, collection, {
      intersection: ["bfi-2022-critics", "bfi-2022-directors", "tspdt-1000"],
      wishes: collection.wishes,
      ...options,
    }).map(({ film }) => filmKey(film));
  const siblings = { query: "#387" };
  assert.deepEqual(
    new Set(find(siblings)),
    new Set([filmKey(jetee), filmKey(other)]),
  );
  assert.deepEqual(find({ ...siblings, state: "未看" }), [filmKey(other)]);
  assert.deepEqual(find({ state: "想看" }), [filmKey(other)]);
  assert.deepEqual(find({ ...siblings, facets: { month: "2023-01" } }), [
    filmKey(jetee),
  ]);
  assert.deepEqual(find({ ...siblings, facets: { month: "2023-02" } }), []);
  const seen = browseCatalogue(makeCatalogue(films, poll), library(db, poll), {
    intersection: ["bfi-2022-directors", "tspdt-1000"],
    state: "已看",
    top: 10,
    desc: true,
  });
  assert.deepEqual(
    seen.map(({ film }) => film),
    [love, vertigo],
  );
  assert.equal(seen[1].locations.length, 4);
  assert.ok(seen[1].locations.every(({ source }) => source !== "criterion"));
});

test("one ranked sleeve per film; moving either way crosses shelves without dropping ties", () => {
  for (const index of [poll, directorsIndex]) {
    const { films } = index;
    const keys = films.map(filmKey);
    const ranks = new Map();
    for (const [i, f] of films.entries()) {
      assert.equal(adjacentSpine(films, keys[i], -1), keys[i - 1]);
      assert.equal(adjacentSpine(films, keys[i], 1), keys[i + 1]);
      const range = shelfGroup(f);
      assert.equal(rangeSelection(films, new Map(), range, keys[i]), keys[i]);
      if (ranks.has(f.poll.rank)) assert.equal(ranks.get(f.poll.rank), range);
      ranks.set(f.poll.rank, range);
    }
    assert.equal(rangeLabel(1, films.at(-1).poll.rank, true), "51 — 100 名");
    assert.equal(
      rangeSelection(films, new Map([[keys[54], []]]), 1, keys[1]),
      keys[54],
    );
    assert.equal(rangeSelection(films, new Map(), 1), keys[51]);
  }
});

test("both polls share CC's filter and rating controls without duplicating unnumbered films", () => {
  for (const index of [poll, directorsIndex]) {
    const model = pollWithScores(index);
    const browse = (filters) =>
      browseCatalogue(model, library(db, index), filters);
    assert.equal(model.info.size, index.films.length);
    assert.deepEqual(
      browse().map((r) => r.film),
      index.films,
    );
    for (const f of index.films) {
      const meta = metadata(f);
      assert.ok(coverArt(f, true).cover, f.title);
      assert.ok(meta.genres.length && meta.countries.length, f.title);
    }
    for (const desc of [false, true]) {
      const rows = browse({ sort: "douban", desc });
      assert.deepEqual(
        rows.slice(0, 3).map((r) => r.score),
        desc ? [10, 4, 2] : [2, 4, 10],
      );
      assert.ok(rows.slice(3).every((r) => r.score == null));
    }
    assert.deepEqual(
      browse({ state: "想看", wishes: [filmKey(vertigo)] }).map(
        (r) => r.film.zh,
      ),
      ["迷魂记"],
    );
    assert.deepEqual(
      browse({
        state: "已看",
        top: index.poll.top,
        cc: true,
        query: "#147",
      }).map((r) => r.film.spine),
      [147],
    );
  }
  const rows = browseCatalogue(
    makeCatalogue(directorsIndex.films, directorsIndex),
    library(db, directorsIndex),
    {
      facets: { decade: "1970 年代", country: "美国", genre: "犯罪" },
      sort: "rank",
    },
  );
  const ranks = rows.map((r) => r.film.poll.rank);
  assert.ok(ranks.includes(3) && ranks.includes(26));
  assert.deepEqual(
    ranks,
    ranks.toSorted((a, b) => a - b),
  );
  assert.equal(rows.length, 6);
});

test("poll-only films use their own art, subject, and viewing month across both lists", () => {
  const data = {
    ...db,
    local: [{ ...filmRef(vertigo), key: "later", date: "2025-02-02" }],
  };
  for (const index of [poll, directorsIndex]) {
    const found = browseCatalogue(
      makeCatalogue(index.films, index),
      library(data, index),
      {
        facets: { month: "2025-02" },
        sort: "watched",
        desc: true,
      },
    );
    assert.equal(found.length, 1);
    const [{ film, latest }] = found;
    assert.equal(latest, "2025-02-02");
    assert.equal(titleLogo(film).language, "zh");
    assert.equal(
      subjectFor(film, [{ ...filmRef(jetee), id: "123" }], {
        123: filmKey(jetee),
      }),
      vertigo.douban,
    );
    assert.equal(
      subjectFor(film, [{ ...filmRef(film), id: "123" }], {
        123: filmKey(vertigo),
      }),
      "123",
    );
  }
});

test("a wish for a programme member survives the switch to CC without wishing for the box", () => {
  const filters = { state: "想看", wishes: [filmKey(jetee), filmKey(vertigo)] };
  const model = makeCatalogue(catalog, cc);
  for (const unfold of [false, true]) {
    const found = browseCatalogue(model, library(blank(), cc), {
      ...filters,
      facets: { unfold },
    });
    assert.deepEqual(
      found.map((r) => filmKey(r.film)),
      [filmKey(jetee)],
    );
  }
});

test("directors' 100 includes all 104 works and keeps BFI tie order", () => {
  const { films, byId } = directorsIndex;
  assert.equal(films.length, 104);
  assert.equal(byId.size, 104);
  assert.equal(new Set(films.map(filmKey)).size, 104);
  assert.equal(new Set(films.map((f) => f.poll.still)).size, 104);
  assert.deepEqual(
    films.slice(0, 5).map((f) => [f.poll.rank, f.poll.title]),
    [
      [1, "2001: A Space Odyssey"],
      [2, "Citizen Kane"],
      [3, "The Godfather"],
      [4, "Tokyo Story"],
      [4, "Jeanne Dielman, 23 Quai du Commerce, 1080 Bruxelles"],
    ],
  );
  for (const f of films) {
    assert.equal(
      f.poll.rank,
      films.findIndex((t) => t.poll.rank === f.poll.rank) + 1,
    );
    assert.equal(
      f.poll.tied,
      films.filter((t) => t.poll.rank === f.poll.rank).length > 1,
    );
    assert.equal(match(row(f), directorsIndex), f);
    assert.ok(f.zh && f.poll.director && f.poll.year);
    assert.match(f.poll.url, /^https:\/\/www\.bfi\.org\.uk\/film\//);
    assert.match(f.poll.still, /^https:\/\/core-cms\.bfi\.org\.uk\//);
    assert.match(editionLabel(f), /导演榜/);
  }
  const find = (filters) =>
    filterPoll(films, library(db, directorsIndex), filters);
  assert.equal(find({ query: "=93" }).length, 12);
  assert.equal(find({ top: directors.top }).length, 25);
  assert.equal(find({ cc: true }).length, 76);
  assert.equal(find({ cc: true, top: directors.top }).length, 20);
  assert.equal(films.filter((f) => f.parentSpine).length, 4);
  assert.equal(find({ query: "Caché" })[0].douban, "1438066");
  assert.equal(find({ query: "#17" })[0].douban, "1293691");
  assert.match(playerLinks(find({ query: "暖暖内含光" })[0])[0].href, /id=38&/);
});

test("polls share 93 work keys, not ranks; their unique viewings stay separate", () => {
  const shared = directorsIndex.films.filter((f) => poll.byId.has(f.douban));
  assert.equal(shared.length, 93);
  for (const f of shared) {
    const original = poll.byId.get(f.douban);
    assert.equal(original.poll.id, f.poll.id);
    assert.equal(filmKey(original), filmKey(f));
    assert.equal(original.poll.still, f.poll.still);
  }
  const loveD = directorsIndex.byId.get(love.douban);
  assert.equal(loveD.poll.rank, 9);
  assert.equal(loveD.poll.tied, true);
  assert.equal(love.poll.rank, 5);
  assert.equal(love.poll.tied, false);
  const onlyD = directorsIndex.byId.get("5964718");
  const onlyC = byTitle("Rear Window");
  const local = [
    { ...filmRef(vertigo), key: "again", date: "2025-01-01", note: "绿色" },
  ];
  const data = { ...db, local, synced: [...db.synced, row(onlyD), row(onlyC)] };
  const a = library(data, poll),
    b = library(data, directorsIndex);
  for (const f of [love, vertigo, jetee])
    assert.deepEqual(memberViewing(f, a), memberViewing(f, b));
  assert.equal(memberViewing(vertigo, b).note, "绿色");
  assert.equal(memberViewing(onlyD, a), undefined);
  assert.equal(memberViewing(onlyC, b), undefined);
  assert.equal(memberViewing(onlyD, b).id, onlyD.douban);
  assert.equal(a.records.length, 5);
  assert.equal(b.records.length, 5);
});

test("2022 critics: source order, stable work IDs, no tie split or bogus Spine", () => {
  assert.equal(films.length, 264);
  assert.equal(new Set(films.map(filmKey)).size, 264);
  assert.equal(new Set(films.map((f) => f.poll.still)).size, 264);
  assert.equal(poll.byId.size, 263);
  assert.equal(films[0].spine, 484);
  assert.equal(love.poll.rank, 5);
  assert.equal(byTitle("Fanny and Alexander").spine, 263);
  assert.equal(byTitle("Imitation of Life").spine, undefined);
  assert.equal(byTitle("Blue").spine, undefined);
  assert.equal(byTitle("The Night of the Hunter").douban, "1293582");
  assert.equal(match(row(byTitle("Daisies")), poll), byTitle("Daisies"));
  assert.equal(films.filter((f) => f.spine).length, 150);
  assert.equal(films.filter((f) => f.parentSpine).length, 7);
  for (const f of films) {
    const { rank, tied, still, url, cc: key } = f.poll;
    assert.equal(rank, films.findIndex((g) => g.poll.rank === rank) + 1);
    assert.equal(tied, films.filter((g) => g.poll.rank === rank).length > 1);
    assert.ok(f.zh && f.poll.director && f.poll.year);
    assert.match(still, /^https:\/\/core-cms\.bfi\.org\.uk\//);
    assert.match(url, /^https:\/\/www\.bfi\.org\.uk\//);
    assert.equal(filmFor(poll, filmRef(f)), f);
    assert.equal(key ?? "bfi:" + f.poll.id, filmKey(f));
    assert.doesNotMatch(editionLabel(f), /undefined|NaN/);
    assert.ok(coverArt(f).color);
    if (f.douban) assert.equal(match(row(f), poll), f);
  }
});

test("filtered ranks retain their original order; search distinguishes CC from BFI", () => {
  const collection = library(db, poll);
  const find = (filters) => filterPoll(films, collection, filters);
  assert.equal(find({ top: 100 }).length, 100);
  assert.equal(find({ cc: true }).length, 157);
  assert.equal(find({ top: 100, cc: true }).length, 67);
  assert.equal(find({ query: "=243" }).length, 22);
  assert.equal(find({ query: "147" }).includes(love), false);
  assert.deepEqual(find({ query: "#147" }), [love]);
  assert.ok(find({ query: "#" + jetee.parentSpine }).includes(jetee));
  assert.deepEqual(find({ query: "迷魂记" }), [vertigo]);
  assert.deepEqual(find({ query: "Wong Kar Wai", status: "seen" }), [love]);
  assert.deepEqual(find({ status: "seen", cc: true }), [love, jetee]);
  assert.equal(find({ status: "unseen" }).length, 261);
  assert.equal(find({ query: "1958" }).includes(vertigo), true);
});

test("same film and unnumbered shorts share viewings; poll-only dates leave CC untouched", () => {
  const local = [
    {
      ...filmRef(love),
      key: "db" + love.douban,
      source: "豆瓣",
      id: love.douban,
      date: "2023-01-01",
      note: "楼梯",
    },
    { ...filmRef(vertigo), key: "rewatch", date: "2024-01-01", note: "绿色" },
    { ...filmRef(jetee), key: "photo", date: "2025-01-01" },
    { spine: jetee.parentSpine, key: "box", date: "2026-01-01" },
  ];
  const records = { ...db, local };
  const rank = library(records, poll),
    atlas = library(records, cc);
  assert.deepEqual(rank.history.get(147), atlas.history.get(147));
  assert.equal(memberViewing(love, rank).note, "楼梯");
  assert.deepEqual(
    rank.memberHistory.get(jetee.memberKey),
    atlas.memberHistory.get(jetee.memberKey),
  );
  assert.equal(rank.history.has(jetee.parentSpine), false);
  assert.equal(rank.memberHistory.get(vertigo.memberKey).length, 2);
  assert.equal(memberViewing(vertigo, rank).note, "绿色");
  assert.equal(memberViewing(vertigo, atlas), undefined);
  assert.deepEqual(atlas.unmapped, [row(vertigo)]);
  assert.equal(rank.records.length, 5);
  assert.equal(coverArt(vertigo, true).cover.includes("/w500/"), true);
  assert.match(playerLinks(vertigo)[0].href, /id=426&/);
  assert.equal(poll.members.get(vertigo.memberKey).parentSpine, undefined);
  assert.equal(cc.members.has(vertigo.memberKey), false);
  assert.equal(editionLabel(vertigo).includes("SPINE"), false);
  assert.equal(
    filmKey(
      pollIndex({ ...critics, rows: [{ ...vertigo.poll, rank: 1 }] }, cc)
        .films[0],
    ),
    filmKey(vertigo),
  );
});

test("manual matches hold across reloads; one part of West of the Tracks is not the complete film", () => {
  const full = byTitle("West of the Tracks");
  const data = {
    ...blank(),
    synced: [
      { id: "1309215", title: "铁西区", year: 2002, date: "2024-01-01" },
    ],
  };
  assert.equal(library(data, poll).records.length, 0);
  const saved = JSON.parse(
    JSON.stringify({ ...data, bindings: { 1309215: filmKey(full) } }),
  );
  assert.equal(memberViewing(full, library(saved, poll)).date, "2024-01-01");
  assert.equal(library(saved, cc).records.length, 0);
  assert.equal(
    library({ ...db, bindings: { [love.douban]: 0 } }, poll).history.size,
    0,
  );
});
