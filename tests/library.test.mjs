import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adjacentSpine,
  blank,
  importRows,
  library,
  indexCatalog,
  filmKey,
  filmFor,
  filmRef,
  findFilm,
  matchingMembers,
  memberViewing,
  searchCatalog,
  sample,
  match,
  stamp,
  rangeSelection,
} from "../src/collection.js";
import { buildJourney } from "../src/journey.js";
import { lastFilms } from "../src/lastFilm.js";
import {
  firstWatch,
  markSucceeded,
  setWish,
  withDoubanLists,
  writeTarget,
} from "../src/doubanSync.js";
import { pollIndex, polls } from "../src/polls.js";

const films = JSON.parse(
  readFileSync(new URL("../public/catalog.json", import.meta.url)),
);
const index = indexCatalog(films);
test("new subject links preserve overrides and do not turn part links into write targets", () => {
  const film = index.byNumber.get(1352);
  const data = {
    ...blank(),
    synced: [{ id: "3089572", title: "同行枪手", date: "2026-12-20" }],
  };
  const collection = library(data, index);
  assert.equal(collection.history.get(1352)?.length, 1);
  assert.equal(writeTarget(data, collection, film), "3089572");
  const ignored = { ...data, bindings: { 3089572: 0 } };
  assert.equal(library(ignored, index).history.has(1352), false);
  assert.equal(writeTarget(ignored, library(ignored, index), film), undefined);
  for (const member of index.members.values()) {
    if (!member.douban)
      assert.equal(writeTarget(data, collection, member), undefined);
  }
});
test("catalogue search includes sets, but never rebinds a single film to a set", () => {
  const before = index.byNumber.get(856);
  assert.deepEqual(
    searchCatalog(films, "Before Sunrise").map((f) => f.spine),
    [857, 856],
  );
  assert.equal(findFilm(before, "Before Sunrise"), false);
  assert.deepEqual(
    searchCatalog(films, "#0857").map((f) => f.spine),
    [857],
  );
  const infernal = index.byNumber.get(1159);
  assert.deepEqual(searchCatalog(films, "无间道Ⅱ"), [infernal]);
  assert.deepEqual(searchCatalog(films, "无间道2"), [infernal]);
  assert.deepEqual(
    matchingMembers(infernal.program, "无间道3").map((m) => m.douban),
    ["1307694"],
  );
  assert.deepEqual(
    matchingMembers(infernal.program, "Infernal Affairs II").map((m) => m.zh),
    ["无间道Ⅱ"],
  );
  assert.equal(matchingMembers(infernal.program, "2003").length, 2);
  assert.deepEqual(
    matchingMembers(index.byNumber.get(468).program, "海胆").map((m) => m.year),
    [1954, 1928],
  );
});

test("member dates come from the film's diary, never from a parent record", () => {
  const infernal = index.byNumber.get(1159);
  const before = index.byNumber.get(856);
  const data = {
    ...blank(),
    local: [
      { spine: 857, key: "a", date: "2025-11-01" },
      { spine: 857, key: "b", date: "2026-01-01" },
    ],
    synced: [
      { id: "1307914", title: "无间道", year: 2002, date: "2021-03-16" },
    ],
  };
  const collection = library(data, index);
  assert.equal(memberViewing(before.program[0], collection).date, "2026-01-01");
  assert.equal(
    memberViewing(infernal.program[0], collection).date,
    "2021-03-16",
  );
  assert.equal(memberViewing(infernal.program[1], collection), undefined);
  assert.deepEqual([...collection.history.keys()], [857]);
  for (const override of [0, 1159]) {
    const bound = library({ ...data, bindings: { 1307914: override } }, index);
    assert.equal(memberViewing(infernal.program[0], bound), undefined);
  }
});
test("Infernal Affairs: three subjects on one day have independent diaries and zero implied Spines", () => {
  const box = index.byNumber.get(1159);
  const ids = ["1307914", "1307106", "1307694"];
  const data = {
    ...blank(),
    synced: ids.map((id) => ({ id, title: "无间道", date: "2020-04-03" })),
  };
  const collection = library(data, index);
  assert.equal(collection.unmapped.length, 0);
  assert.equal(collection.matched.length, 3);
  assert.equal(collection.history.size, 0);
  assert.equal(collection.memberHistory.size, 3);
  assert.equal(collection.records.length, 3);
  for (const [i, part] of box.program.entries()) {
    const record = memberViewing(part, collection);
    assert.equal(record.id, ids[i]);
    assert.equal(record.spine, undefined);
    assert.equal(record.parentSpine, 1159);
    assert.equal(filmFor(index, record).title, part.title);
    assert.equal(memberViewing(part, collection, "2021-01"), undefined);
  }
  const second = index.members.get(filmKey(box.program[1]));
  data.local = [
    { ...collection.records[1], note: "天台", type: "一句话" },
    { ...filmRef(second), key: "rewatch", date: "2024-02-01" },
  ];
  const again = library(data, index);
  assert.equal(again.history.size, 0);
  assert.equal(again.records.length, 4);
  assert.equal(again.memberHistory.get(second.memberKey)[1].note, "天台");
  assert.equal(memberViewing(second, again, "2020-04").id, ids[1]);
  assert.equal(buildJourney(again.records).films, 3);
  const rewatch = buildJourney(again.records, "rewatch");
  assert.equal(rewatch.total, 1);
  assert.equal(rewatch.groups[0].rows[0].entry.memberKey, second.memberKey);
  assert.equal(rewatch.groups[0].rows[0].ordinal, 2);
});

test("corrections preserve notes across member and Spine assignments, and explicit dismissal wins", () => {
  const part = index.byNumber.get(1159).program[2];
  const sync = { id: "12345", date: "", title: part.title, year: 2003 };
  const data = {
    ...blank(),
    synced: [sync],
    local: [
      { key: "db12345", source: "豆瓣", id: sync.id, spine: 147, note: "雨" },
    ],
  };
  assert.equal(match(sync, index), null);
  assert.equal(library(data, index).unmapped.length, 1);
  data.bindings[sync.id] = filmKey(part);
  const linked = library(data, index);
  assert.equal(linked.records[0].note, "雨");
  assert.equal(linked.records[0].spine, undefined);
  assert.equal(memberViewing(part, linked).date, "");
  assert.equal(linked.history.size, 0);
  data.local = linked.records;
  data.bindings[sync.id] = 147;
  const moved = library(data, index);
  assert.equal(moved.history.get(147)[0].note, "雨");
  assert.equal(moved.records[0].memberKey, undefined);
  data.bindings[sync.id] = 0;
  assert.equal(library(data, index).records.length, 0);
});

test("reissued shorts share a diary, not the whole box; matching requires an ID or a unique title and year", () => {
  const vol = index.byNumber.get(184).program[0];
  const both = index.byNumber.get(518).program[0];
  const item = { title: vol.title, year: vol.year, date: "2022-01-01" };
  assert.equal(match({ title: vol.title }, index), null);
  assert.equal(match(item, index).memberKey, filmKey(both));
  const data = {
    ...blank(),
    synced: [{ ...item, id: vol.douban || "12" }],
    local: [{ spine: 518, key: "parent", date: item.date }],
  };
  const linked = library(data, index);
  assert.equal(linked.records.length, 2);
  assert.equal(linked.memberHistory.size, 1);
  assert.equal(memberViewing(vol, linked), memberViewing(both, linked));
  assert.equal(
    memberViewing(index.byNumber.get(518).program[1], linked),
    undefined,
  );
  assert.equal(
    match({ id: "1298561" }, index).memberKey,
    filmKey(index.byNumber.get(480).program[0]),
  );
  assert.deepEqual(
    matchingMembers(index.byNumber.get(468).program, "海胆").map(
      (m) => match({ title: m.title, year: m.year }, index).year,
    ),
    [1954, 1928],
  );
});

const synced = [
  { id: "1291557", title: "花樣年華", date: "2023-05-01", year: 2000 },
];

test("arrow keys follow catalogue order across shelves and stop at either end", () => {
  for (const [i, film] of films.entries()) {
    assert.equal(adjacentSpine(films, film.spine, 1), films[i + 1]?.spine);
    assert.equal(adjacentSpine(films, film.spine, -1), films[i - 1]?.spine);
  }
  const sparse = [{ spine: 99 }, { spine: 101, kind: "set" }];
  assert.equal(adjacentSpine(sparse, 99, 1), 101);
  assert.equal(adjacentSpine(sparse, 101, -1), 99);
  assert.equal(adjacentSpine(sparse, 100, 1), undefined);
});

test("turning the spine strip restores a selection, then prefers a watched film, then the first spine", () => {
  const history = new Map([
    [108, []],
    [147, []],
    [1350, []],
  ]);
  assert.equal(rangeSelection(films, history, 1, 197), 197);
  assert.equal(rangeSelection(films, history, 1, 2), 108);
  assert.equal(rangeSelection(films, history, 1), 108);
  assert.equal(rangeSelection(films, history, 2), 201);
  assert.equal(rangeSelection(films, history, 13, 1399), 1350);
  assert.equal(rangeSelection(films, new Map(), 13), 1301);
});

test("demo is separate, dates are ordered, rewatch count is not coverage", () => {
  const result = library(sample(films), index);
  assert.equal(library(blank(), index).history.size, 0);
  assert.equal(result.history.size, 156);
  assert.equal(result.history.get(147).length, 11);
  assert.equal(result.history.has(1), false);
  assert.equal(result.history.get(2)[0].date, "2023-07-24");
  assert.equal(result.records[0].spine, 147);
  assert.ok(
    result.records.every((r, i) => !i || r.date <= result.records[i - 1].date),
  );
});

test("past halfway: 2/3 of a director qualifies, 1/2 of the box does not", () => {
  const data = sample(films);
  const groups = () =>
    lastFilms(films, index, library(data, index)).filter((group) =>
      group.remaining.some((item) => item.spine === 181),
    );
  const [{ items, ...director }, ...others] = groups();
  assert.deepEqual(others, []);
  assert.deepEqual(
    items.map((i) => [i.spine, i.seen]),
    [
      [180, true],
      [181, false],
      [212, true],
    ],
  );
  assert.deepEqual(director, {
    kind: "director",
    label: "维尔戈特·斯耶曼",
    total: 3,
    watched: 2,
    remaining: [
      {
        film: index.byNumber.get(181),
        spine: 181,
        upcoming: false,
        seen: false,
      },
    ],
  });
  data.local.push({ spine: 181, date: "2026-07-01", key: "last" });
  assert.deepEqual(groups(), []);
});

test("completion plan: all three films stay in programme order with the latest personal viewing", () => {
  const data = {
    ...blank(),
    local: [
      { spine: 859, key: "last", date: "2024-01-01" },
      { spine: 857, key: "first", date: "2019-10-12" },
      { spine: 857, key: "again", date: "2025-02-03" },
    ],
  };
  const box = lastFilms(films, index, library(data, index)).find(
    (group) => group.spine === 856,
  );
  assert.deepEqual(
    box.items.map((item) => [item.film.title, item.seen, item.entry?.key]),
    [
      ["Before Sunrise", true, "again"],
      ["Before Sunset", false, undefined],
      ["Before Midnight", true, "last"],
    ],
  );
  assert.deepEqual(
    box.remaining.map((item) => item.spine),
    [858],
  );
});

test("past halfway: wishes and rewatches never fill an unnumbered slot, and the third diary removes it", () => {
  const box = index.byNumber.get(1159);
  const [first, second, third] = box.program.map((part) => ({
    id: part.douban,
    title: part.title,
    date: "",
  }));
  const data = {
    ...blank(),
    synced: [first],
    syncedWishes: [third],
    local: [
      { memberKey: filmKey(box.program[0]), date: "2025-06-07", key: "again" },
    ],
  };
  const remaining = () => lastFilms(films, index, library(data, index));
  assert.deepEqual(remaining(), []);
  data.synced.push(second);
  const [{ items, ...set }, ...others] = remaining();
  assert.deepEqual(others, []);
  assert.deepEqual(
    items.map((i) => [i.film.title, i.seen, i.entry?.date]),
    [
      [first.title, true, "2025-06-07"],
      [second.title, true, ""],
      [third.title, false, undefined],
    ],
  );
  assert.deepEqual(set, {
    kind: "set",
    label: "无间道三部曲",
    spine: 1159,
    total: 3,
    watched: 2,
    remaining: [
      {
        film: index.members.get(filmKey(box.program[2])),
        spine: 1159,
        upcoming: false,
        seen: false,
      },
    ],
  });
  data.synced.push(third);
  assert.deepEqual(remaining(), []);
  data.synced.pop();
  data.local.push({ spine: 1159, date: "2025-10-01", key: "whole" });
  const collection = library(data, index);
  assert.deepEqual(lastFilms(films, index, collection), []);
  assert.equal(memberViewing(box.program[2], collection), undefined);
});

test("past halfway: a box and director each include the same work once, even if not yet released", () => {
  const short = { title: "One", year: 1991 };
  const second = { title: "Two", year: 1992 };
  const last = {
    spine: 103,
    title: "Three",
    year: 1993,
    releaseDate: "2027-01-01",
  };
  const rows = [
    {
      spine: 101,
      title: "Short films",
      director: "A",
      program: [short, second],
    },
    {
      spine: 102,
      title: "All films",
      director: "A",
      program: [short, second, last],
    },
    { ...last, director: "A" },
  ];
  const idx = indexCatalog(rows);
  const data = blank();
  const groups = (today = "2027-01-01") =>
    lastFilms(rows, idx, library(data, idx), today);
  assert.deepEqual(groups(), []);
  data.local.push({ spine: 101, key: "shorts", date: "2026-10-01" });
  const expected = (upcoming) =>
    [
      { kind: "set", label: "All films", spine: 102 },
      { kind: "director", label: "A" },
    ].map((group) => ({
      ...group,
      total: 3,
      watched: 2,
      items: [
        ...[short, second].map((part) => ({
          film: idx.members.get(filmKey(part)),
          spine: 101,
          upcoming: false,
          seen: true,
          boxEntry: data.local[0],
        })),
        { film: rows[2], spine: 103, upcoming, seen: false },
      ],
      remaining: [{ film: rows[2], spine: 103, upcoming, seen: false }],
    }));
  assert.deepEqual(groups("2026-12-31"), expected(true));
  assert.deepEqual(groups(), expected(false));
  data.local.push({
    memberKey: filmKey(short),
    key: "single",
    date: "2026-09-01",
  });
  const entry = groups()[0].items[0];
  assert.equal(entry.entry.key, "single");
  assert.equal(entry.boxEntry, undefined);
  data.local.push({ spine: 103, key: "last", date: "2027-01-01" });
  assert.deepEqual(groups(), []);
});

test("past halfway: 3/5 lists both remaining titles; 2/4 and finished groups are excluded", () => {
  const rows = [
    "Five",
    "Five",
    "Five",
    "Five",
    "Five",
    "Four",
    "Four",
    "Four",
    "Four",
  ].map((director, i) => ({ spine: i + 1, title: "Film " + i, director }));
  rows[4].releaseDate = "2027-01-01";
  const idx = indexCatalog(rows);
  const data = {
    ...blank(),
    local: [1, 2, 3, 6, 7].map((spine) => ({ spine, date: "" })),
  };
  const directors = () =>
    lastFilms(rows, idx, library(data, idx), "2026-12-01").filter(
      (g) => g.kind === "director",
    );
  const [{ items, ...director }, ...others] = directors();
  assert.deepEqual(others, []);
  assert.deepEqual(
    items.map((i) => i.spine),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(director, {
    kind: "director",
    label: "Five",
    total: 5,
    watched: 3,
    remaining: [
      { film: rows[3], spine: 4, upcoming: false, seen: false },
      { film: rows[4], spine: 5, upcoming: true, seen: false },
    ],
  });
  data.local.push({ spine: 4, date: "" }, { spine: 5, date: "" });
  assert.deepEqual(directors(), []);
});

test("past halfway: sort by completion, breaking ties by fewer remaining works", () => {
  const rows = [];
  const data = blank();
  for (const [director, count, seen] of [
    ["A", 6, 4],
    ["B", 5, 3],
    ["C", 3, 2],
    ["D", 4, 3],
  ]) {
    for (let i = 0; i < count; i++) {
      const spine = rows.length + 1;
      rows.push({ spine, title: "Film " + spine, director });
      if (i < seen) data.local.push({ spine, date: "" });
    }
  }
  const idx = indexCatalog(rows);
  const groups = lastFilms(rows, idx, library(data, idx));
  assert.deepEqual(
    groups.filter((g) => g.kind === "director").map((g) => g.label),
    ["D", "C", "A", "B"],
  );
});

test("past halfway: spine intervals and ambiguous director credits do not create plans", () => {
  const rows = [
    { spine: 1, title: "A", director: "Multiple / Directors" },
    { spine: 2, title: "B", director: "Multiple / Directors" },
    { spine: 3, title: "C", director: "Multiple / Directors" },
    { spine: 4, title: "D", director: "Solo" },
    { spine: 5, title: "E", director: "Solo" },
    {
      spine: 6,
      title: "Pair",
      director: "多位导演",
      program: [
        { title: "G", year: 1990 },
        { title: "H", year: 2000 },
      ],
    },
  ];
  const idx = indexCatalog(rows);
  for (const seen of [
    [1, 2, 4],
    [1, 2, 3, 4, 5],
  ]) {
    const local = seen.map((spine) => ({
      spine,
      key: String(spine),
      date: "",
    }));
    const collection = library({ ...blank(), local }, idx);
    const groups = lastFilms(rows, idx, collection);
    assert.deepEqual(groups, []);
  }
});

test("ID, title/year, search by translated title or zero-padded number, and ambiguous matches", () => {
  assert.equal(match(synced[0], index).spine, 147);
  assert.equal(match({ ...synced[0], id: "90000" }, index), null);
  assert.equal(findFilm(films[146], "#0147"), true);
  assert.equal(findFilm(films[146], "花樣年華"), true);
  assert.equal(findFilm(films[689], "下女"), true);
  const testIndex = indexCatalog([
    { spine: 1, title: "One", year: 2000 },
    { spine: 2, title: "One", year: 2001 },
    { spine: 3, title: "Box", kind: "set", year: 1990 },
  ]);
  assert.equal(match({ title: "One" }, testIndex), null);
  assert.equal(match({ title: "One", year: 2001 }, testIndex).spine, 2);
  assert.equal(match({ title: "Box", year: 1990 }, testIndex), null);
});

test("import can be repeated; personal notes survive a rematch, rewatches never get overwritten", () => {
  const local = [
    {
      key: "db1291557",
      spine: 147,
      date: synced[0].date,
      note: "雨",
      source: "豆瓣",
      id: "1291557",
    },
    { key: "local", spine: 147, date: "2025-08-01", note: "灯" },
  ];
  const data = { ...blank(), synced, local };
  const result = library(data, index);
  assert.equal(result.history.size, 1);
  assert.deepEqual(
    result.history.get(147).map((r) => r.note),
    ["灯", "雨"],
  );
  const moved = library({ ...data, bindings: { 1291557: 2 } }, index);
  assert.equal(moved.history.get(2)[0].note, "雨");
  assert.equal(moved.history.get(147).length, 1);
  assert.equal(
    library({ ...data, bindings: { 1291557: 0 } }, index).unmapped.length,
    1,
  );
});

test("a matched undated film counts toward coverage but not any month", () => {
  const unknown = { ...synced[0], date: "" };
  const result = library(
    {
      ...blank(),
      synced: [unknown],
      local: [{ key: "local", spine: 2, date: "2023-05-02" }],
    },
    index,
  );
  assert.equal(result.history.size, 2);
  assert.equal(result.records.at(-1).spine, 147);
  assert.equal(stamp(result.history.get(147)[0].date), "日期未知");
  assert.equal(
    result.records.filter((entry) => entry.date.startsWith("2023-05")).length,
    1,
  );
});

test("invalid dates and unknown formats fail before mutation; duplicate subjects don't multiply", () => {
  assert.equal(importRows(JSON.stringify([...synced, ...synced])).length, 1);
  assert.throws(() => importRows("[]"));
  assert.throws(() =>
    importRows(JSON.stringify([{ ...synced[0], date: "2024-02-30" }])),
  );
  assert.throws(() => importRows("abc"));
});

test("wish snapshots use the same film identity across CC and BFI without recording a viewing", () => {
  const old = { local: [], wishes: [856], bindings: {}, synced: [] };
  const part = { id: "1307106", title: "无间道Ⅱ", date: "" };
  const unknown = { id: "999999999", title: "未知", date: "" };
  const data = withDoubanLists(old, [], [...synced, part, unknown], "cinefan");
  const cc = library(data, index);
  const member = filmKey(index.byNumber.get(1159).program[1]);
  assert.deepEqual(cc.wishes, [856, 147, member]);
  assert.deepEqual(cc.matchedWishes.map(filmKey), [147, member]);
  assert.deepEqual(cc.unmappedWishes, [unknown]);
  assert.deepEqual(cc.records, []);
  assert.deepEqual(library(old, index).wishes, [856]);
  for (const poll of Object.values(polls)) {
    const bfi = library(data, pollIndex(poll, index));
    assert.deepEqual(bfi.wishes, [147]);
    assert.equal(bfi.records.length, 0);
  }
  assert.deepEqual(library({ ...data, synced }, index).wishes, [856, member]);
  assert.throws(() => withDoubanLists(data, [], [], "other"), /账号/);
  assert.deepEqual(withDoubanLists(data, [], [], "cinefan").wishes, old.wishes);
});

test("remote wishes obey corrected bindings, local removal and explicit re-adding", () => {
  const row = { ...synced[0], id: "99999999" };
  const data = withDoubanLists(
    { ...blank(), bindings: { [row.id]: 147 } },
    [],
    [row],
    "cinefan",
  );
  assert.deepEqual(library(data, index).wishes, [147]);
  const removed = setWish(data, 147, false, row.id);
  const refreshed = withDoubanLists(removed, [], [row], "cinefan");
  assert.deepEqual(library(refreshed, index).wishes, []);
  const restored = setWish(refreshed, 147, true, row.id);
  assert.deepEqual(library(restored, index).wishes, [147]);
  const cleared = withDoubanLists(removed, [], [], "cinefan");
  const fresh = withDoubanLists(cleared, [], [row], "cinefan");
  assert.deepEqual(library(fresh, index).wishes, [147]);
  const unbound = { ...fresh, bindings: { [row.id]: 0 } };
  assert.deepEqual(library(unbound, index).wishes, []);
  assert.deepEqual(library(unbound, index).unmappedWishes, [row]);
});

test("confirmed wishes immediately show, then follow the remote list while local-only wishes survive", () => {
  const local = setWish(setWish(blank(), 1, true), 147, true, synced[0].id);
  const item = { ...synced[0], key: 147, interest: "wish" };
  const confirmed = markSucceeded(local, item);
  assert.deepEqual(local.wishes, [1, 147]);
  assert.deepEqual(confirmed.wishes, [1]);
  assert.deepEqual(library(confirmed, index).wishes, [1, 147]);
  assert.deepEqual(library(confirmed, index).matchedWishes.map(filmKey), [147]);
  assert.deepEqual(markSucceeded(confirmed, item), confirmed);
  const refreshed = withDoubanLists(confirmed, [], [], "cinefan");
  assert.deepEqual(library(refreshed, index).wishes, [1]);
  const removed = markSucceeded(setWish(confirmed, 147, false, item.id), {
    ...item,
    interest: "unwish",
  });
  assert.deepEqual(removed.syncedWishes, []);
  assert.deepEqual(library(removed, index).wishes, [1]);
});

test("a backdated first watch marked on Douban is not a rewatch when imported later", () => {
  const first = { key: "a", spine: 147, date: "2013-08-17", note: "雨" };
  const later = { key: "b", spine: 147, date: "2025-09-18", note: "灯" };
  const pending = { ...blank(), syncedWishes: synced, local: [first, later] };
  const confirmed = markSucceeded(pending, {
    id: synced[0].id,
    interest: "collect",
    key: 147,
    recordKey: first.key,
  });
  assert.deepEqual(confirmed.syncedWishes, []);
  assert.deepEqual(confirmed.local, [first, later]);
  const edited = { ...first, date: "2014-03-04", note: "雨夜" };
  const data = withDoubanLists(
    { ...confirmed, local: [edited, later] },
    synced,
    [],
    "cinefan",
  );
  const libraryAfterReload = library(JSON.parse(JSON.stringify(data)), index);
  assert.deepEqual(libraryAfterReload.records, [later, edited]);
  assert.equal(libraryAfterReload.matched.length, 1);
  assert.equal(
    library({ ...data, bindings: { 1291557: 2 } }, index).records.length,
    3,
  );
  assert.equal(library({ ...data, local: [later] }, index).records.length, 2);
});

test("only an unambiguous single title with a trusted subject can be marked", () => {
  const data = blank();
  const cc = library(data, index);
  const love = index.byNumber.get(147);
  assert.equal(writeTarget(data, cc, love), "1291557");
  const box = index.byNumber.get(1159);
  assert.equal(writeTarget(data, cc, box), undefined);
  assert.equal(
    writeTarget(data, cc, index.members.get(filmKey(box.program[1]))),
    "1307106",
  );
  const noId = { ...love, douban: undefined };
  const row = { ...synced[0], spine: 147, id: "444" };
  const guessed = { ...cc, matchedWishes: [row] };
  assert.equal(writeTarget(data, guessed, noId), undefined);
  assert.equal(writeTarget(data, guessed, love), undefined);
  const corrected = { ...data, bindings: { 444: 147 } };
  assert.equal(writeTarget(corrected, guessed, noId), "444");
  assert.equal(
    writeTarget({ ...data, bindings: { 1291557: 0 } }, cc, love),
    undefined,
  );
  assert.equal(firstWatch(undefined, 0), true);
  assert.equal(firstWatch(undefined, 1), false);
  assert.equal(firstWatch({ note: "仅本地" }, 0), false);
  assert.equal(firstWatch(undefined, 0, true), false);
});

test("removing a purely local wish never hides a new wish on Douban", () => {
  const local = setWish(blank(), 147, true);
  const removed = setWish(local, 147, false, "1291557");
  const next = withDoubanLists(removed, [], synced, "cinefan");
  assert.deepEqual(library(next, index).wishes, [147]);
});
