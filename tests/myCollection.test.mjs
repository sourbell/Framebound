import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../public/catalog.json" with { type: "json" };
import { blank, indexCatalog, library } from "../src/collection.js";
import { directorIndex } from "../src/directors.js";
import {
  archiveYears,
  compareImport,
  personalArchive,
  selectArchive,
} from "../src/myCollection.js";

const { index } = directorIndex(indexCatalog(catalog));
const row = (id, title, date = "2025-01-01") => ({
  id: String(id),
  title,
  date,
});
function read(input) {
  const data = { ...blank(), ...input };
  return personalArchive(data, index, library(data, index));
}

test("one subject, one card: retain both film and TV lists, only for the right season", () => {
  const cards = read({
    synced: [
      row(1291557, "花样年华"),
      row(26088510, "双峰 第三季"),
      row(1295526, "双峰 第一季"),
      row(80000001, "花样年华"),
    ],
    syncedWishes: [row(1307914, "无间道")],
  });
  assert.equal(cards.length, 5);
  const find = (id) => cards.find((r) => r.id === String(id));
  assert.deepEqual(
    find(1291557).locations.map((a) => a.label),
    ["CC #147", "BFI 影评人 #5", "BFI 导演 #9", "TSPDT #17"],
  );
  assert.equal(find(26088510).kind, "series");
  assert.equal(find(26088510).season.n, 3);
  assert.ok(find(26088510).locations.some((a) => a.list === "bbc"));
  assert.ok(find(26088510).locations.some((a) => a.list === "tspdt-1000"));
  assert.ok(!find(1295526).locations.some((a) => a.list === "bbc"));
  assert.ok(find(1295526).locations.some((a) => a.list === "rs"));
  assert.equal(find(1307914).locations[0].label, "CC 套装 #1159");
  assert.equal(find(1307914).status, "wish");
  assert.equal(find(80000001).locations.length, 0);
});

test("manual viewings, wishes and episode progress fill out the archive without duplicates", () => {
  const cards = read({
    synced: [row(1291557, "花样年华", "2024-05-18")],
    local: [
      { spine: 147, date: "2026-04-20", note: "又遇到那场雨", key: "rewatch" },
      { spine: 2, date: "2026-04-18", key: "first" },
    ],
    wishes: [73, 147],
    seriesProgress: {
      "tv1396:2": { episode: 3, updated: Date.parse("2026-05-18T12:00Z") },
    },
    seriesNotes: { "tv1396:1": { date: "2025-12-09", note: "沙漠" } },
  });
  assert.deepEqual(
    cards.map((r) => [r.status, r.date]),
    [
      ["watching", "2026-05-18"],
      ["watched", "2026-04-20"],
      ["watched", "2026-04-18"],
      ["watched", "2025-12-09"],
      ["wish", ""],
    ],
  );
  assert.equal(cards[1].entries.length, 2);
  assert.equal(cards[1].entries[0].note, "又遇到那场雨");
  assert.equal(cards[3].entries[0].note, "沙漠");
  assert.equal(cards[0].season.episode, 3);
});

test("unlisted subjects retain short-review viewings and private annotations without attaching the wrong remake", () => {
  const [record] = read({
    synced: [
      {
        ...row(88888001, "新片", "2026-03-11"),
        firstNote: { date: "2024-07-01", note: "初看在夏天" },
        rewatches: [{ date: "2025-09-10", note: "秋日" }],
      },
    ],
    local: [
      {
        id: "88888001",
        key: "db88888001",
        source: "豆瓣",
        date: "2024-07-01",
        note: "初看修改",
        spine: 147,
      },
    ],
    bindings: { 88888001: 0 },
  });
  assert.deepEqual(
    record.entries.map(({ date, note }) => [date, note]),
    [
      ["2025-09-10", "秋日"],
      ["2024-07-01", "初看修改"],
    ],
  );
  assert.equal(record.date, "2025-09-10");
  assert.equal(record.locations.length, 0);
});

test("recognise explicit season hints, keep ambiguous subjects visible and honour private type corrections", () => {
  const items = [
    row(80900001, "星海 第二季"),
    row(80900002, "花季"),
    { ...row(80900003, "同名片"), aliases: ["Same Name Season 1"] },
    { ...row(80900004, "城外"), medium: "film" },
    row(80900005, "第一季风"),
    row(80900006, "星海 第三季"),
  ];
  const cards = read({
    synced: items,
    subjectTypes: { 80900002: "series", 80900006: "film" },
  });
  assert.deepEqual(
    cards.map((c) => c.kind),
    ["series", "series", "series", "film", "unknown", "film"],
  );
  assert.equal(
    cards.every((c) => !c.locations.length),
    true,
  );
});

test("filters include older rewatches, distinguish wish dates, and combine membership, kind and personal rating", () => {
  const cards = read({
    synced: [
      { ...row(1291557, "花样年华", "2018-05-09"), myRating: 4, year: 2000 },
      { ...row(2373195, "绝命毒师 第一季", "2025-12-03"), myRating: 5 },
      {
        ...row(81000001, "海湾 第三季", "2025-12-04"),
        aliases: ["The Bay S03"],
        year: 2021,
      },
    ],
    local: [{ spine: 147, key: "second", date: "2025-09-09", note: "小巷" }],
    syncedWishes: [
      row(81000002, "小城", "2025-12-12"),
      row(81000003, "孤岛", ""),
    ],
  });
  const titles = (filters) => selectArchive(cards, filters).map((r) => r.title);
  assert.deepEqual(titles({ kind: "series", membership: "unlisted" }), [
    "海湾 第三季",
  ]);
  assert.deepEqual(titles({ membership: "multi", order: "rating" }), [
    "绝命毒师 第一季",
    "花样年华",
  ]);
  assert.deepEqual(titles({ year: "2018", month: "05" }), ["花样年华"]);
  assert.deepEqual(titles({ query: "小巷" }), ["花样年华"]);
  assert.deepEqual(titles({ query: "Bay s03" }), ["海湾 第三季"]);
  assert.deepEqual(titles({ query: "81000003" }), ["孤岛"]);
  assert.deepEqual(titles({ status: "wish", year: "2025", month: "12" }), [
    "小城",
  ]);
  assert.deepEqual(titles({ order: "year" }), [
    "海湾 第三季",
    "绝命毒师 第一季",
    "花样年华",
    "小城",
    "孤岛",
  ]);
  assert.deepEqual(titles({ kind: "unknown", membership: "unlisted" }), [
    "小城",
    "孤岛",
  ]);
  assert.deepEqual(titles({ status: "watched", month: "12" }), [
    "海湾 第三季",
    "绝命毒师 第一季",
  ]);
});

test("year strip counts a subject once in each matching year and counts wish and progress separately", () => {
  const cards = read({
    synced: [
      {
        ...row(90081104, "重看", "2024-08-02"),
        rewatches: [{ date: "2025-03-16" }, { date: "2025-08-02" }],
      },
      row(90081105, "没有日期", ""),
    ],
    syncedWishes: [row(90081106, "期待", "2025-02-04")],
    seriesProgress: {
      "tv1396:1": { episode: 1, updated: new Date(2025, 4, 11).getTime() },
    },
  });
  assert.deepEqual(archiveYears(cards), [
    { year: "2024", count: 1 },
    { year: "2025", count: 3 },
  ]);
  assert.deepEqual(archiveYears(cards, "08"), [
    { year: "2024", count: 1 },
    { year: "2025", count: 1 },
  ]);
  assert.deepEqual(archiveYears(cards, "03"), [{ year: "2025", count: 1 }]);
});

test("pre-import check compares exact watched, wished and local IDs even if totals are identical", () => {
  const watched = [row(2373195, "绝命毒师 第一季")];
  const wishes = [row(81000012, "未上榜片")];
  const original = {
    ...blank(),
    synced: watched,
    syncedWishes: wishes,
    wishes: [147],
  };
  const incoming = [...wishes, row(1291557, "花样年华")];
  const comparison = compareImport(original, watched, incoming, index);
  assert.deepEqual(comparison, {
    missingWatched: 0,
    missingWishes: 0,
    addedWatched: 0,
    addedWishes: 1,
    localWishes: 1,
    matchedLocal: 1,
    groups: [["新增想看", [incoming[1]]]],
  });
  const sameCount = compareImport(
    original,
    [row(12300009, "其他")],
    [...wishes, row(80900009, "花样年华")],
    index,
  );
  assert.equal(sameCount.missingWatched, 1);
  assert.equal(sameCount.addedWatched, 1);
  assert.equal(sameCount.matchedLocal, 0);
  const manual = compareImport(
    { ...original, bindings: { 1291557: 0 } },
    watched,
    incoming,
    index,
  );
  assert.equal(manual.matchedLocal, 0);
});

test("a series season also ranked as a film retains its season edits and rewatches without duplicating the synced viewing", () => {
  const [card] = read({
    synced: [
      {
        ...row(26088510, "双峰 第三季", "2020-03-14"),
        medium: "series",
        firstNote: { date: "2020-02-10", note: "远端初看" },
        rewatches: [{ date: "2021-01-01", note: "旧电影院" }],
      },
    ],
    seriesNotes: {
      "tv1920:3": { date: "2020-02-10", note: "剧集页改过的札记" },
    },
    seriesRewatches: {
      "tv1920:3": [{ key: "private-1", date: "2023-01-01", note: "回看" }],
    },
  });
  assert.deepEqual(
    card.entries.map((r) => r.note),
    ["回看", "旧电影院", "剧集页改过的札记"],
  );
  assert.equal(card.date, "2023-01-01");
  assert.ok(card.locations.some((p) => p.list === "tspdt-1000"));
});

test("distinct film-side edits on a shared season are searchable, but an imported rewatch is counted only once", () => {
  const [record] = read({
    synced: [
      {
        ...row(26088510, "双峰 第三季", "2019-06-09"),
        rewatches: [
          { date: "2024-01-10", note: "夜晚" },
          { date: "2024-01-10", note: "清晨" },
        ],
      },
    ],
    local: [
      {
        key: "db-rewatch:26088510:2024-01-10:1",
        source: "豆瓣短评",
        id: "26088510",
        note: "另一条札记",
      },
    ],
    seriesRewatches: {
      "tv1920:3": [
        {
          key: "after",
          date: "2024-01-10",
          origin: "remote:26088510:1",
          note: "剧集札记",
        },
      ],
    },
  });
  assert.equal(record.entries.length, 3);
  assert.ok(
    record.search.includes("另一条札记") && record.search.includes("剧集札记"),
  );
  assert.ok(record.entries.some((e) => e.note === "夜晚"));
});

test("classifying personal records follows the imported category even for crossover works, not the shelf theme", () => {
  const [card] = read({
    synced: [{ ...row(26088510, "双峰 第三季"), medium: "film" }],
  });
  assert.equal(card.kind, "film");
  assert.ok(card.show && card.film);
});

test("different Douban subjects manually linked to one shelf title never share private diaries or turn wishes into viewings", () => {
  const cards = read({
    synced: [
      {
        ...row(1291557, "花样年华"),
        firstNote: { date: "2020-04-09", note: "原版的初看" },
      },
    ],
    syncedWishes: [row(89012344, "花样年华 加长版")],
    bindings: { 89012344: 147 },
  });
  const alt = cards.find((r) => r.id === "89012344");
  assert.equal(alt.status, "wish");
  assert.deepEqual(alt.entries, []);
  assert.ok(!alt.search.includes("原版的初看"));
  assert.equal(cards.find((r) => r.id === "1291557").entries.length, 1);
});

test("收藏里的剧集也按书架来源顺序展示，保留各自的并列和单集季别", () => {
  const cards = read({
    synced: [row(2373195, "绝命毒师 第一季"), row(1307847, "兄弟连")],
  });
  const bb = cards.find((r) => r.id === "2373195");
  assert.deepEqual(
    bb.locations.filter((p) => p.source).map((p) => p.label),
    ["BBC #3", "WGA #13", "IMDb #1", "DFTV #1"],
  );
  const brothers = cards.find((r) => r.id === "1307847");
  assert.equal(brothers.locations.find((p) => p.list === "bbc").tied, true);
});
