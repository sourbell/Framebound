import test from "node:test";
import assert from "node:assert/strict";
import { blank, filmKey, indexCatalog, library } from "../src/collection.js";
import { withDoubanLists } from "../src/doubanSync.js";
import { buildJourney } from "../src/journey.js";

const film = { title: "Session", spine: 20, douban: "1314" };
const part = { title: "Session II", year: 2022, douban: "1315" };
const index = indexCatalog([
  film,
  { title: "Box", spine: 21, program: [part] },
]);
const mark = { id: film.douban, title: film.title, date: "2024-04-01" };
const firstNote = { date: "2020-04-01", type: "声音", note: "钟声" };
const repeat = { date: "2021-04-01", type: "颜色", note: "红" };
const sync = (data, journal) =>
  withDoubanLists(data, [{ ...mark, ...journal }], [], "cinefan", index);
const entries = (data) => library(data, index).records;

test("restore the first note onto the Douban watch, not as an extra viewing", () => {
  const saved = sync(blank(), { firstNote });
  assert.equal(saved.synced[0].date, mark.date);
  assert.deepEqual(saved.local, []);
  const again = sync(JSON.parse(JSON.stringify(saved)), { firstNote });
  const [entry] = entries(again);
  assert.equal(entries(again).length, 1);
  assert.equal(entry.key, "db1314");
  assert.equal(entry.source, "豆瓣");
  assert.equal(entry.fromReview, true);
  assert.equal(entry.note, firstNote.note);
  assert.equal(entry.type, firstNote.type);
  assert.equal(entry.date, firstNote.date);
  const unknown = sync(blank(), { firstNote, date: "" });
  assert.deepEqual(entries(unknown), [entry]);
});

test("new remote notes replace the same slots, but edits on this browser win", () => {
  const old = sync(blank(), { firstNote, rewatches: [repeat] });
  const fresh = {
    firstNote: { ...firstNote, note: "钟声渐远" },
    rewatches: [{ ...repeat, note: "暗红" }],
  };
  const updated = sync(old, fresh);
  assert.deepEqual(
    entries(updated).map((e) => e.note),
    ["暗红", "钟声渐远"],
  );
  assert.deepEqual(
    entries(updated).map((e) => e.key),
    entries(old).map((e) => e.key),
  );
  const local = entries(old).map((e) => ({ ...e, note: "我的" + e.note }));
  const edited = sync({ ...old, local }, fresh);
  assert.deepEqual(
    entries(edited).map((e) => e.note),
    ["我的红", "我的钟声"],
  );
  const datesOnly = sync(updated, {
    firstNote: { date: firstNote.date },
    rewatches: [{ date: repeat.date }],
  });
  for (const next of [
    datesOnly,
    sync(updated, { rewatchInvalid: true }),
    sync(updated, {}),
  ])
    assert.deepEqual(entries(next), entries(updated));
});

test("same-day restored rewatches stay after a linked local first watch in chronological order", () => {
  const localFirst = {
    ...firstNote,
    spine: film.spine,
    key: "manual",
    created: 30,
  };
  const sameDay = { ...repeat, date: firstNote.date };
  const data = sync(
    { ...blank(), local: [localFirst] },
    { firstNote, rewatches: [sameDay] },
  );
  const records = entries(data);
  assert.deepEqual(
    records.map((r) => r.note),
    ["红", "钟声"],
  );
  assert.equal(records[1].key, localFirst.key);
  assert.equal(buildJourney(records, "rewatch").total, 1);
  const later = sync(data, { firstNote, rewatches: [sameDay, repeat] });
  assert.deepEqual(
    entries(later).map((r) => r.date),
    [repeat.date, firstNote.date, firstNote.date],
  );
});

test("adding an actual first-watch date to an old rewatch backup links the correct manual watch", () => {
  const manual = {
    ...firstNote,
    key: "local",
    spine: film.spine,
    note: "私人札记",
  };
  const old = sync({ ...blank(), local: [manual] }, { rewatches: [repeat] });
  const migrated = sync(old, { firstNote, rewatches: [repeat] });
  assert.deepEqual(
    entries(migrated).map((r) => r.note),
    ["红", "私人札记"],
  );
  assert.equal(migrated.local[0], manual);
});

test("remote notes fill local dates but never undo a deliberate local clearing", () => {
  const local = [firstNote, repeat].map(({ date }, i) => ({
    date,
    key: "mine" + i,
    spine: film.spine,
    note: "",
  }));
  const journal = { firstNote, rewatches: [repeat] };
  const saved = sync({ ...blank(), local }, journal);
  const restored = entries(saved);
  assert.deepEqual(
    restored.map((r) => r.key),
    ["mine1", "mine0"],
  );
  assert.deepEqual(
    restored.map((r) => r.note),
    ["红", "钟声"],
  );
  assert.ok(saved.local.every((r) => !r.note));
  const cleared = sync(
    {
      ...saved,
      local: saved.local.map((r) => ({ ...r, noteCleared: true })),
    },
    journal,
  );
  assert.deepEqual(
    entries(cleared).map((r) => r.note),
    ["", ""],
  );
});

test("journal entries follow a corrected work binding across a box and a poll", () => {
  const saved = sync(blank(), { firstNote, rewatches: [repeat] });
  const key = filmKey(part);
  const corrected = { ...saved, bindings: { [mark.id]: key } };
  const member = index.members.get(key);
  const poll = indexCatalog([], [{ ...member, poll: { rank: 33 } }]);
  for (const idx of [index, poll]) {
    const info = library(corrected, idx);
    assert.equal(info.history.size, 0);
    assert.deepEqual(
      info.memberHistory.get(key).map((r) => r.note),
      ["红", "钟声"],
    );
  }
  assert.equal(entries({ ...saved, bindings: { [mark.id]: 0 } }).length, 0);
});

test("compact first and repeat notes render as sentences without inventing a category on a bare date", () => {
  const journal = {
    firstNote: { date: firstNote.date, note: "晚风" },
    rewatches: [{ date: repeat.date, note: "红" }, { date: "2022-03-04" }],
  };
  const saved = sync(blank(), journal);
  const next = sync(JSON.parse(JSON.stringify(saved)), journal);
  assert.deepEqual(entries(next), entries(saved));
  assert.deepEqual(
    entries(next).map((r) => [r.note, r.type]),
    [
      [undefined, undefined],
      ["红", "一句话"],
      ["晚风", "一句话"],
    ],
  );
  assert.ok(!Object.hasOwn(next.synced[0].firstNote, "type"));
});

test("switching to compact notes keeps prior categories through same-day reorder and edits", () => {
  const date = repeat.date;
  const previous = sync(blank(), {
    firstNote,
    rewatches: [repeat, { date, type: "一件东西", note: "船票" }],
  });
  const compact = {
    firstNote: { date: firstNote.date, note: "钟声渐远" },
    rewatches: [
      { date, note: "船票" },
      { date, note: "暗红" },
    ],
  };
  const updated = sync(previous, compact);
  assert.deepEqual(
    entries(updated).map((row) => [row.note, row.type]),
    [
      ["暗红", "颜色"],
      ["船票", "一件东西"],
      ["钟声渐远", "声音"],
    ],
  );
  assert.deepEqual(entries(sync(updated, compact)), entries(updated));
  const local = [{ ...entries(previous)[0], note: "本机颜色" }];
  const kept = sync({ ...previous, local }, compact);
  assert.equal(entries(kept)[0].note, "本机颜色");
  assert.equal(entries(kept)[0].type, "颜色");
  assert.ok(!JSON.stringify(kept.synced).includes("本机颜色"));
});

test("compact rows match local viewing text before falling back to date, even for categorised notes", () => {
  const date = firstNote.date;
  const local = [
    { spine: film.spine, key: "private", date, type: "颜色", note: "本机私记" },
    { spine: film.spine, key: "first", ...firstNote },
    { spine: film.spine, key: "coin", date, type: "一件东西", note: "硬币" },
    {
      spine: film.spine,
      key: "empty",
      date: repeat.date,
      type: "声音",
      note: "",
    },
  ];
  const compact = {
    firstNote: { date, note: firstNote.note },
    rewatches: [
      { date, note: "硬币" },
      { date },
      { date: repeat.date, note: "风声" },
    ],
  };
  const backup = sync({ ...blank(), local }, compact);
  assert.equal(backup.synced[0].localFirst, "first");
  assert.deepEqual(
    backup.synced[0].rewatches.map((r) => r.localKey),
    ["coin", "private", "empty"],
  );
  const restored = entries(backup);
  assert.equal(restored.length, local.length);
  assert.equal(restored.at(-1).key, "first");
  assert.equal(restored[0].type, "声音");
  assert.equal(restored[0].note, "风声");
  assert.ok(!JSON.stringify(backup.synced).includes("本机私记"));
  assert.deepEqual(entries(sync(backup, compact)), restored);
});
