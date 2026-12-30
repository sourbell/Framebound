import test from "node:test";
import assert from "node:assert/strict";
import { blank } from "../src/collection.js";
import { withDoubanLists } from "../src/doubanSync.js";
import { reviewPlan, reviewPreview, parseJournal } from "../src/reviewText.js";
import seasonArt from "../src/tv-season-art.json" with { type: "json" };
import {
  badge,
  entriesFor,
  filterSeries,
  lists,
  localKey,
  nextSeason,
  scopeName,
  scopeOf,
  seasonName,
  seriesLibrary,
  bindSeason,
  matchCandidates,
  editViewing,
  viewingRows,
  reviewTarget,
  filterHistory,
  shows,
  subjectLink,
  tonight,
} from "../src/series.js";

const title = (name) => shows.find((s) => s.cn === name);
const rank = (list, n) => entriesFor(list).find((r) => r.source.rank === n);
const mark = (id, date = "2024-05-09") => ({
  id: String(id),
  date,
  title: "ignored",
});
const library = (ids) =>
  seriesLibrary({ ...blank(), synced: ids.map((id) => mark(id)) });

test("unlinked seasons are unresolved, not unwatched or automatically added to the plan", () => {
  const bb = title("绝命毒师");
  const key = localKey(bb, 2);
  const data = {
    synced: bb.ids.map((id) => mark(id)),
    seriesBindings: { [key]: null },
  };
  const lib = seriesLibrary(data);
  const state = lib.progress.get(bb.id);
  assert.equal(state.seen, 4);
  assert.equal(state.unresolved, 1);
  assert.equal(state.done, false);
  assert.equal(filterSeries(lib, { plan: true }).length, 0);
  assert.ok(
    filterSeries(lib, { status: "unresolved" }).some((r) => r.show === bb),
  );
  assert.equal(
    filterSeries(lib, { status: "unseen", query: "绝命毒师" }).length,
    0,
  );
  const missing = shows.find((s) => s.ids.every((id) => !id));
  assert.ok(
    !filterSeries(lib, { status: "unseen" }).some((r) => r.show === missing),
  );
  const partial = seriesLibrary({ ...data, synced: [mark(bb.ids[0])] });
  assert.equal(nextSeason(rank("dft", 1), partial.progress.get(bb.id)), 3);
  assert.equal(nextSeason(rank("dft", 1), state, "unresolved"), 2);
});

test("correcting a season is reversible, private, unique and survives a new import", () => {
  const bb = title("绝命毒师");
  const personal = { ...blank(), synced: [mark("987654321"), mark(bb.ids[1])] };
  const id = "987654321";
  const fixed = bindSeason(
    personal,
    bb,
    1,
    "https://movie.douban.com/subject/987654321/?from=x",
  );
  const info = seriesLibrary(
    withDoubanLists(fixed, personal.synced, [], "test"),
  );
  assert.equal(info.matches, 2);
  const season = info.progress.get(bb.id).seasons[0];
  assert.equal(season.id, Number(id));
  assert.ok(season.custom);
  assert.equal(
    subjectLink(bb, 1, season.id),
    "https://movie.douban.com/subject/987654321/",
  );
  assert.equal(seriesLibrary(personal).matches, 1);
  assert.throws(() => bindSeason(fixed, bb, 2, id), /已经关联/);
  assert.throws(() => bindSeason(fixed, bb, 1, String(bb.ids[2])), /已经关联/);
  for (const value of [
    "",
    "0",
    "3e6",
    "https://movie.douban.com.bad/subject/1234567/",
    "https://movie.douban.com/people/12345/",
  ]) {
    assert.throws(() => bindSeason(fixed, bb, 2, value), /编号|链接/);
  }
  const detached = bindSeason(fixed, bb, 1, null);
  assert.equal(seriesLibrary(detached).matches, 1);
  const reset = bindSeason(detached, bb, 1);
  assert.deepEqual(reset.seriesBindings, {});
  assert.equal(
    seriesLibrary(reset).progress.get(bb.id).seasons[0].id,
    bb.ids[0],
  );
  assert.equal(
    seriesLibrary({
      ...fixed,
      seriesBindings: { ...fixed.seriesBindings, [localKey(bb, 2)]: id },
    }).matches,
    1,
  );
});

test("local suggestions prefer matching season labels, retain the source and never bind by name", () => {
  const bb = title("绝命毒师");
  const data = {
    synced: [
      mark(bb.ids[0]),
      { ...mark(9123456), title: "绝命毒师 第三季" },
      { ...mark(9123457), title: "同名电影", aliases: ["Breaking Bad"] },
    ],
    syncedWishes: [{ ...mark(9123458), title: "绝命毒师 第二季" }],
  };
  const rows = matchCandidates(data, bb, 2, "");
  assert.equal(rows[0].id, "9123458");
  assert.equal(rows[0].wish, true);
  assert.equal(rows.find((r) => r.id === "9123456").otherSeason, 3);
  assert.throws(
    () => bindSeason(data, bb, 2, "https://movie.douban.com/subject/9123456/"),
    /S03/,
  );
  assert.ok(!rows.some((x) => x.id === String(bb.ids[0])));
  assert.equal(matchCandidates(data, bb, 2, "同名")[0].id, "9123457");
  assert.equal(seriesLibrary(data).matches, 1);
});

test("a personal review queue needs explicit season evidence and never counts a suggestion", () => {
  const bb = title("绝命毒师"),
    office = title("办公室");
  const data = {
    synced: [
      mark(bb.ids[0]),
      {
        ...mark(98765432),
        title: "绝命毒师 第三季",
        aliases: ["Breaking Bad Season 3"],
        year: 2010,
      },
      { ...mark(98765431), title: "绝命毒师 第二季", year: 1996 },
      { ...mark(98765430), title: "办公室 第一季", year: 2001 },
      { ...mark(98765429), title: "办公室" },
      { ...mark(98765428), title: "绝命毒师：电影 第二季" },
    ],
    syncedWishes: [
      { ...mark(98765433), title: "Breaking Bad Season 5", year: 2012 },
    ],
  };
  const lib = seriesLibrary(data);
  assert.equal(lib.matches, 1);
  assert.equal(lib.wishMatches, 0);
  assert.equal(lib.suggestions, 2);
  assert.equal(lib.progress.get(office.id).seasons[0].suggested, false);
  assert.equal(lib.progress.get(bb.id).seasons[4].suggested, true);
  const rows = filterSeries(lib, { status: "review" });
  assert.deepEqual(
    rows.map((r) => r.show.cn),
    ["绝命毒师"],
  );
  assert.equal(nextSeason(rows[0], lib.progress.get(bb.id), "review"), 3);
  const fixed = bindSeason(data, bb, 3, "98765432");
  assert.equal(seriesLibrary(fixed).suggestions, 1);
  assert.equal(seriesLibrary(fixed).matches, 2);
  assert.equal(seriesLibrary(bindSeason(fixed, bb, 5, null)).suggestions, 0);
});

test("plan shows a concrete gap, can sort by last visit and keeps unresolved slots separate", () => {
  const bb = title("绝命毒师"),
    sherlock = title("神探夏洛克"),
    stranger = title("怪奇物语");
  const lib = seriesLibrary({
    synced: [
      mark(bb.ids[0]),
      mark(bb.ids[2]),
      mark(sherlock.ids[0], "2026-01-02"),
      ...stranger.ids.slice(0, 4).map((id) => mark(id, "2018-04-21")),
    ],
    seriesBindings: { [localKey(bb, 4)]: null },
  });
  assert.deepEqual(
    filterSeries(lib, { plan: true, sort: "recent" }).map((r) => r.show.cn),
    ["神探夏洛克", "绝命毒师", "怪奇物语"],
  );
  assert.deepEqual(
    filterSeries(lib, { plan: true, sort: "fewest" }).map((r) => r.show.cn),
    ["怪奇物语", "绝命毒师", "神探夏洛克"],
  );
  assert.deepEqual(
    filterSeries(lib, { plan: true, status: "gap" }).map((r) => r.show.cn),
    ["绝命毒师"],
  );
  assert.deepEqual(
    filterSeries(lib, { plan: true, status: "one" }).map((r) => r.show.cn),
    ["怪奇物语"],
  );
  assert.equal(lib.progress.get(bb.id).remaining, 2);
  assert.equal(nextSeason(rank("dft", 1), lib.progress.get(bb.id)), 2);
});

test("season rewatches remain separate on the same day, merge with backups once and survive removal of a local copy", () => {
  const bb = title("绝命毒师");
  const first = {
    ...mark(bb.ids[0], "2020-05-01"),
    firstNote: { date: "2020-05-01", note: "第一次" },
  };
  const start = { ...blank(), synced: [first] };
  const again = { date: "2024-11-09", note: "第二遍", repeat: true, key: "t1" };
  const second = editViewing(start, bb, 1, again);
  const third = editViewing(second, bb, 1, {
    ...again,
    key: "t2",
    note: "第三遍",
  });
  const rows = (data) =>
    seriesLibrary(data).progress.get(bb.id).seasons[0].entries;
  assert.deepEqual(
    viewingRows(rows(third)).map((r) => [r.kind, r.note]),
    [
      ["重看", "第三遍"],
      ["重看", "第二遍"],
      ["初看", "第一次"],
    ],
  );
  assert.equal(seriesLibrary(third).matches, 1);
  assert.equal(seriesLibrary(third).progress.get(bb.id).recent, "2024-11-09");
  const synced = withDoubanLists(
    third,
    [
      {
        ...first,
        rewatches: [{ date: again.date, note: "第二遍" }, { date: again.date }],
      },
    ],
    [],
    "x",
  );
  assert.equal(seriesLibrary(synced).history.length, 3);
  assert.deepEqual(
    rows(synced).map((r) => r.note),
    ["第三遍", "第二遍", "第一次"],
  );
  const edited = editViewing(synced, bb, 1, { ...again, note: "新想法" });
  assert.equal(rows(edited).length, 3);
  assert.equal(rows(edited)[1].note, "新想法");
  assert.equal(rows(editViewing(edited, bb, 1, again, true))[1].note, "第二遍");
  assert.equal(rows(start).length, 1);
  assert.throws(
    () => editViewing(start, bb, 1, { ...again, date: "2018-01-01" }),
    /初看/,
  );
  assert.throws(() => editViewing(start, bb, 2, again), /初看/);
  assert.throws(
    () => editViewing(start, bb, 1, { ...again, date: "2022-02-31" }),
    /日期/,
  );
});

test("review preview and a clean import restore only the chosen season, not its neighbours", () => {
  const bb = title("绝命毒师");
  const base = {
    ...blank(),
    synced: [mark(bb.ids[0], "2023-03-02"), mark(bb.ids[1], "2023-03-05")],
  };
  const one = editViewing(base, bb, 1, {
    date: "2023-03-02",
    note: "初看第一季",
  });
  const again = editViewing(one, bb, 1, {
    repeat: true,
    key: "x",
    date: "2024-12-09",
    note: "又一遍",
  });
  const state = seriesLibrary(again).progress.get(bb.id).seasons;
  const rows = viewingRows(state[0].entries);
  const plan = reviewPlan("保留原短评", rows);
  const text = reviewPreview(plan, new Set(rows.map((r) => r.key)), false);
  assert.equal(
    text,
    "保留原短评\n\n2024.12.09 重看 · 又一遍\n2023.03.02 初看 · 初看第一季",
  );
  const watched = [
    { ...base.synced[0], ...parseJournal(text) },
    base.synced[1],
  ];
  const clean = seriesLibrary(withDoubanLists(blank(), watched, [], "test"));
  assert.equal(clean.history.length, 3);
  assert.equal(clean.progress.get(bb.id).seasons[1].entries[0].note, "");
  assert.equal(clean.progress.get(bb.id).seasons[0].entries[0].note, "又一遍");
  assert.equal(
    seriesLibrary(withDoubanLists(again, watched, [], "test")).history.length,
    3,
  );
  const remoteOnly = editViewing(
    withDoubanLists(blank(), watched, [], "test"),
    bb,
    1,
    { ...clean.history[0], note: "更新感受" },
  );
  assert.equal(seriesLibrary(remoteOnly).history.length, 3);
  assert.equal(seriesLibrary(remoteOnly).history[0].note, "更新感受");
  assert.equal(
    seriesLibrary({
      ...remoteOnly,
      seriesBindings: { [localKey(bb, 1)]: null },
    }).progress.get(bb.id).seasons[0].seen,
    true,
  );
  assert.equal(
    viewingRows(
      seriesLibrary({
        ...remoteOnly,
        seriesBindings: { [localKey(bb, 1)]: null },
      }).progress.get(bb.id).seasons[0].entries,
    )[0].kind,
    "重看",
  );
});

test("a local note or a wish alone never authorizes writing a series review", () => {
  const bb = title("绝命毒师");
  const data = {
    ...blank(),
    account: "a",
    syncedWishes: [mark(bb.ids[1])],
    synced: [mark(bb.ids[0])],
  };
  const edited = editViewing(data, bb, 2, {
    date: "2024-02-03",
    note: "只在本机",
  });
  const seasons = seriesLibrary(edited).progress.get(bb.id).seasons;
  assert.equal(reviewTarget(edited, seasons[0]), "2373195");
  assert.equal(reviewTarget(edited, seasons[1]), undefined);
  assert.equal(reviewTarget({ ...edited, account: "" }, seasons[0]), undefined);
  assert.equal(reviewTarget({ ...edited, synced: [] }, seasons[0]), undefined);
  assert.equal(
    reviewTarget(
      { ...edited, synced: [{ ...mark(bb.ids[0]), rewatchInvalid: true }] },
      seasons[0],
    ),
    undefined,
  );
  const unresolved = seriesLibrary(
    bindSeason(edited, bb, 1, null),
  ).progress.get(bb.id).seasons[0];
  assert.equal(reviewTarget(edited, unresolved), undefined);
});

test("multiline notes, dated backups and account refreshes cannot duplicate a season or revive an obsolete resume point", async () => {
  const { saveEpisode } = await import("../src/series.js");
  const show = title("绝命毒师");
  const key = localKey(show, 1);
  const row = mark(show.ids[0], "2021-09-20");
  const partial = saveEpisode(blank(), show, 1, 3);
  const synced = withDoubanLists(partial, [row], [], "same");
  assert.equal(synced.seriesProgress?.[key], undefined);
  const data = editViewing(synced, show, 1, {
    date: "2022-03-03",
    key: "a",
    repeat: true,
    note: "有一天\n再见",
  });
  const imported = withDoubanLists(
    data,
    [{ ...row, rewatches: [{ date: "2022-03-03", note: "有一天 再见" }] }],
    [],
    "same",
  );
  assert.equal(seriesLibrary(imported).history.length, 2);
  assert.equal(seriesLibrary(imported).history[0].note, "有一天\n再见");
  const changed = withDoubanLists(
    imported,
    [
      {
        ...row,
        rewatches: [{ date: "2022-03-03", note: "另一台设备编辑的短评" }],
      },
    ],
    [],
    "same",
  );
  assert.equal(seriesLibrary(changed).history.length, 2);
  assert.equal(seriesLibrary(changed).history[0].note, "有一天\n再见");
  assert.equal(
    seriesLibrary(
      editViewing(changed, show, 1, { key: "a", repeat: true }, true),
    ).history[0].note,
    "另一台设备编辑的短评",
  );
  assert.equal(data.seriesRewatches[key][0].origin, undefined);
  const late = {
    ...row,
    date: "2025-01-01",
    rewatches: [{ date: "2022-03-03", note: "又见" }],
  };
  const only = seriesLibrary({ synced: [late] }).progress.get(show.id)
    .seasons[0];
  assert.equal(only.date, "");
  assert.equal(only.latest, "2022-03-03");
  assert.deepEqual(
    viewingRows(only.entries).map((r) => r.kind),
    ["重看"],
  );
});

test("history filters use viewing dates, personal text, region, rewatches and undated entries", () => {
  const bb = title("绝命毒师"),
    fleabag = title("伦敦生活");
  const data = {
    synced: [
      {
        ...mark(bb.ids[1], "2021-06-18"),
        rewatches: [{ date: "2024-10-01", note: "沙漠里" }],
      },
      mark(fleabag.ids[0], ""),
    ],
  };
  const { history } = seriesLibrary(data);
  assert.equal(
    filterHistory(history, { region: "US", year: "2024", query: "沙漠" })
      .length,
    1,
  );
  assert.equal(
    filterHistory(history, { type: "repeat", query: "Breaking Bad" })[0].n,
    2,
  );
  assert.equal(filterHistory(history, { year: "unknown" })[0].show, fleabag);
  assert.equal(filterHistory(history, { year: "2008" }).length, 0);
  assert.equal(filterHistory(history, { type: "notes" }).length, 1);
  assert.equal(filterHistory(history, { query: "绝命毒师 S02" }).length, 2);
});

test("alternate Douban subjects resolve to one season and never authorize writing to the wrong ID", () => {
  const grimm = title("格林");
  const legacy = mark(24530464, "2020-01-01");
  const data = { account: "x", synced: [legacy] };
  const s = seriesLibrary(data).progress.get(grimm.id).seasons[2];
  assert.equal(s.seen, true);
  assert.equal(s.id, 24530464);
  assert.equal(reviewTarget(data, s), "24530464");
  const both = seriesLibrary({ synced: [legacy, mark(24381655)] });
  assert.equal(both.matches, 1);
  assert.equal(both.history.length, 1);
  assert.equal(both.progress.get(grimm.id).seasons[2].id, 24381655);
  assert.throws(() => bindSeason(data, grimm, 1, "24530464"), /已经关联/);
  assert.equal(title("无耻之徒(美版)").ids[1], 6727679);
  assert.equal(title("行尸走肉").ids[1], 6517608);
  assert.equal(title("行尸走肉").ids[6], 26654811);
  assert.equal(title("皮囊").ids[5], 6893748);
  assert.equal(title("犯罪心理").ids[18], 37262400);
});

test("a whole-series subject is a single record, without swallowing old season-only notes", () => {
  const show = title("火影忍者疾风传");
  const data = {
    synced: [mark(2053598)],
    seriesNotes: {
      [show.id + ":1"]: { date: "2021-02-01", note: "第一季" },
      [show.id + ":13"]: { date: "2022-01-01", note: "第十三季" },
    },
  };
  assert.equal(show.whole, true);
  assert.equal(seasonName(show, 1), "整剧");
  const lib = seriesLibrary(data);
  const state = lib.progress.get(show.id);
  assert.equal(state.seasons.length, 1);
  assert.equal(state.seen, 1);
  assert.equal(state.seasons[0].note, "");
  assert.equal(lib.matches, 1);
  assert.equal(lib.history.length, 3);
  const older = lib.history.find((x) => x.n === 13);
  assert.equal(seasonName(older.show, older.n), "S13");
  const edited = editViewing(data, older.show, older.n, {
    ...older,
    note: "再记一笔",
  });
  assert.equal(edited.seriesNotes[show.id + ":13"].note, "再记一笔");
  assert.equal(filterSeries(lib, { plan: true }).length, 0);
  const unmarked = seriesLibrary({ ...data, synced: [] });
  assert.equal(unmarked.count, 1);
  assert.equal(unmarked.complete, 0);
  assert.ok(
    !filterSeries(unmarked, { status: "unseen" }).some(
      (r) => r.show.id === show.id,
    ),
  );
});

test("art projection rejects wrong productions, duplicate or misplaced images and reports new seasons without mutating slots", async () => {
  const { projectArt, checkCatalog } =
    await import("../tools/series-catalog.mjs");
  const sample = structuredClone(title("绝命毒师"));
  const copy = structuredClone(sample);
  const raw = {
    title: "绝命毒师 (TV Series 2008)",
    logo: ["zh", "titleHead123", 83, "zh-CN"],
    seasons: [
      [0, "extra", 2008],
      [1, "posterOne", 2008],
      [2, "posterOne", 2009],
      [3, "https://bad/path", 2010],
      [4, "s4img", 2005],
      [5, "posterFive", 2012],
      [6, "six", 2025],
      [7, "seven", 2027],
      [8, "unknown", 0],
    ],
  };
  const project = (patch) =>
    projectArt([sample], { [sample.id]: { ...raw, ...patch } }, 2026);
  const { art, additions } = project({});
  assert.deepEqual(art[sample.id], {
    logo: ["zh", "titleHead123"],
    seasons: { 1: "posterOne", 5: "posterFive" },
  });
  assert.deepEqual(additions, [[sample.id, 6, 2025]]);
  assert.deepEqual(project({ title: "Bad (TV Series 2014)" }).art, {});
  assert.ok(!project({ logo: ["zh", "low", 38, "zh-CN"] }).art[sample.id].logo);
  assert.ok(
    !project({ logo: ["zh", "../bad", 97, "zh-CN"] }).art[sample.id].logo,
  );
  assert.deepEqual(sample, copy);
  assert.deepEqual(
    projectArt([{ ...sample, tmdb: 55555 }], { [sample.id]: raw }, 2026).art,
    {},
  );
  assert.deepEqual(
    projectArt([{ ...sample, tmdb: null }], { [sample.id]: raw }, 2026).art,
    {},
  );
  assert.deepEqual(
    projectArt([{ ...sample, tmdb: 55555 }], { tv55555: raw }, 2026).art,
    art,
  );
  assert.throws(
    () =>
      checkCatalog(
        [{ ...sample, editions: { 9: [55, "Wrong", "poster", "still"] } }],
        {},
      ),
    /edition/i,
  );
  assert.throws(
    () =>
      checkCatalog([{ ...sample, subjectAliases: { 1: [sample.ids[1]] } }], {}),
    /duplicate/i,
  );
  assert.throws(
    () => checkCatalog([sample], { [sample.id]: { seasons: { 8: "s8img" } } }),
    /season/i,
  );
});

test("episode bookmarks survive reimport, direct the next season and never silently mark watched", async () => {
  const { saveEpisode, episodeInfo } = await import("../src/series.js");
  const bb = title("绝命毒师"),
    first = rank("dft", 1);
  const data = blank();
  const partial = saveEpisode(data, bb, 2, 4);
  const lib = seriesLibrary(partial);
  const state = lib.progress.get(bb.id);
  assert.equal(state.seen, 0);
  assert.equal(lib.count, 0);
  assert.equal(lib.history.length, 0);
  assert.equal(state.inProgress.n, 2);
  assert.equal(state.inProgress.episode, 4);
  assert.equal(nextSeason(first, state), 2);
  assert.equal(filterSeries(lib, { plan: true })[0].show, bb);
  assert.equal(filterSeries(lib, { status: "watching" })[0].show, bb);
  assert.ok(
    !filterSeries(lib, { status: "unseen" }).some((r) => r.show === bb),
  );
  assert.equal(episodeInfo(bb, state.seasons[1]).total, 13);
  assert.equal(episodeInfo(bb, state.seasons[1]).next, 5);
  assert.equal(data.seriesProgress, undefined);
  const last = saveEpisode(partial, bb, 2, 13);
  const pending = seriesLibrary(last).progress.get(bb.id);
  assert.equal(episodeInfo(bb, pending.inProgress).next, undefined);
  assert.equal(pending.done, false);
  const refresh = withDoubanLists(last, [mark(bb.ids[0])], [], "test");
  assert.equal(
    seriesLibrary(refresh).progress.get(bb.id).inProgress.episode,
    13,
  );
  const watched = withDoubanLists(refresh, [mark(bb.ids[1])], [], "test");
  assert.equal(
    seriesLibrary(watched).progress.get(bb.id).inProgress,
    undefined,
  );
  assert.throws(() => saveEpisode(watched, bb, 2, 3), /已看/);
  assert.throws(() => saveEpisode(data, bb, 2, -1), /集数/);
  assert.throws(() => saveEpisode(data, bb, 2, 1.5), /集数/);
  const finish = editViewing(last, bb, 2, { date: "2024-05-04", note: "看完" });
  assert.deepEqual(finish.seriesProgress, {});
  assert.equal(seriesLibrary(finish).progress.get(bb.id).seen, 1);
  assert.deepEqual(saveEpisode(last, bb, 2, 0).seriesProgress, {});
  const loose = saveEpisode(bindSeason(data, bb, 2, null), bb, 2, 2);
  assert.equal(filterSeries(seriesLibrary(loose), { plan: true })[0].show, bb);
  const forged = {
    ...partial,
    seriesProgress: {
      [bb.id + ":2"]: { episode: 4, updated: 10, id: 33, n: 4 },
    },
  };
  assert.equal(
    seriesLibrary(forged).progress.get(bb.id).inProgress.id,
    bb.ids[1],
  );
  const solo = saveEpisode(data, title("请回答1988"), 1, 3);
  assert.equal(
    filterSeries(seriesLibrary(solo), { plan: true, status: "one" }).length,
    0,
  );
});

test("edition search selects the matching production without escaping the chosen list scope", () => {
  const lib = library([]);
  assert.deepEqual(
    filterSeries(lib, { query: "是，首相", list: "imdb" }).map(
      (r) => r.source.rank,
    ),
    [194],
  );
  assert.equal(filterSeries(lib, { query: "鬼庄园", list: "imdb" }).length, 0);
  for (const [query, cn, n] of [
    ["鬼庄园", "鬼入侵 / 鬼庄园", 2],
    ["Bly Manor", "鬼入侵 / 鬼庄园", 2],
    ["是，首相", "是，大臣 / 是，首相", 4],
    ["Yes Prime Minister", "是，大臣 / 是，首相", 4],
    ["英伦90", "英伦往事", 3],
    ["锻刀村篇", "鬼灭之刃", 4],
  ]) {
    const row = filterSeries(lib, { query }).find((r) => r.show.cn === cn);
    assert.ok(row, query);
    assert.equal(
      nextSeason(row, lib.progress.get(row.show.id), "", query),
      n,
      query,
    );
  }
});

test("TV snapshot has independent series, edition and subject identities", () => {
  assert.equal(shows.length, 890);
  assert.equal(new Set(shows.map((s) => s.id)).size, shows.length);
  const ids = shows.flatMap((s) => s.ids.filter(Boolean));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 3259);
  assert.equal(title("维兰德").whole, true);
  assert.equal(library([4229274, 10546825, 35918528]).matches, 0);
  assert.equal(title("舞动奇迹").ids[2], 0);
  assert.equal(title("极道鲜师").poster, "weDFRbePkXrV86YKWEzs3WMGws8");
  assert.equal(title("死神 千年血战篇").ids.length, 4);
  assert.equal(title("进击的巨人").episodes[3], 12);
  assert.equal(title("冤家成双对").ct, "GB");
  assert.equal(title("中间人先生").ct, "AU");
  assert.equal(title("克拉克森的农场").ids[4], 37303191);
  assert.equal(title("美国恐怖故事").volumes[13][0], 2026);
  assert.equal(title("万物生灵").ids[6], 37433948);
  assert.equal(title("大世界之旅").ids[5], 37043009);
  assert.equal(title("福尔摩斯历险记").ids.length, 2);
  assert.ok(title("老友记").splitEpisodes.includes(4));
  assert.equal(title("绝命毒师").episodes[5], 16);
  for (const s of shows) {
    assert.match(s.id, /^(?:(?:tv|db)[1-9]\d*|tt\d{7,})$/);
    assert.ok(s.name && s.cn && s.sources.length && s.ids.length);
    assert.ok(s.ids.every((id) => Number.isSafeInteger(id) && id >= 0));
    for (const [n, count] of Object.entries(s.episodes ?? {})) {
      assert.ok(
        !s.whole &&
          n >= 1 &&
          n <= s.ids.length &&
          Number.isSafeInteger(count) &&
          count > 0 &&
          count <= 9999,
        s.cn + " " + n,
      );
    }
    for (const n of s.splitEpisodes ?? []) assert.ok(s.episodes[n]);
    assert.match(s.ct, /^[A-Z]{2}$/);
    if (s.whole) assert.equal(s.ids.length, 1);
    if (s.labels) assert.equal(s.ids.length, s.labels.length);
    if (s.imdb) assert.match(s.imdb, /^tt\d+$/);
    for (const path of [s.poster, s.back].filter(Boolean))
      assert.match(path, /^[A-Za-z0-9]+$/);
    if (s.cover) assert.match(s.cover, /^\d+\/\d+$/);
    for (const [season, [year, poster]] of Object.entries(s.volumes ?? {})) {
      assert.ok(s.ids[Number(season) - 1] && Number(season) > 1);
      assert.ok(!year || (year >= s.year && year <= 2026));
      if (poster) assert.match(poster, /^\d+\/\d+$/);
    }
    for (const a of s.sources) {
      assert.ok(lists[a.list] && Number.isInteger(a.rank) && a.rank > 0);
      if (a.season)
        assert.ok(
          a.season >= 1 && ((s.whole && a.episode) || a.season <= s.ids.length),
          s.cn,
        );
      if (a.through)
        assert.ok(a.through <= s.ids.length && a.through >= a.season);
      if (a.list === "rs") assert.ok(a.episode && a.season);
    }
  }
});

test("season entries have distinct covers and premiere years when available", () => {
  const byKey = new Map(shows.map((s) => [s.id, s]));
  for (const [key, posters] of Object.entries(seasonArt)) {
    const show = byKey.get(key);
    assert.ok(show && !show.eras && !show.labels && show.imdb);
    assert.equal(
      new Set(Object.values(posters)).size,
      Object.keys(posters).length,
    );
    for (const [n, art] of Object.entries(posters)) {
      assert.ok(show.ids[n - 1]);
      assert.match(art, /^\d+\/\d+$/);
    }
  }
  const stranger = title("怪奇物语");
  const covers = [
    stranger.cover,
    ...Object.values(stranger.volumes).map(([, art]) => art),
  ];
  assert.equal(new Set(covers).size, 5);
  assert.equal(stranger.volumes[4][0], 2022);
  assert.equal(stranger.volumes[5][0], 2025);
  assert.equal(Object.keys(seasonArt[stranger.id]).length, 5);
  const lib = seriesLibrary({
    synced: [
      { ...mark(stranger.ids[3]), poster: "9/2873896406" },
      { ...mark(stranger.ids[4]), poster: "https://example.org/invalid" },
    ],
  });
  const records = lib.progress.get(stranger.id).seasons;
  assert.equal(records[3].poster, "9/2873896406");
  assert.equal(records[4].poster, undefined);
  assert.equal(title("瑞克和莫蒂").volumes[9][0], 2026);
});

test("complete lists keep ties and the full set of award years without treating nominees as winners", () => {
  for (const [list, total] of Object.entries({
    dft: 500,
    bbc: 100,
    wga: 101,
    imdb: 250,
    jp: 129,
    kr: 111,
    rs: 100,
  })) {
    const entries = entriesFor(list);
    assert.equal(entries.length, total, list);
    assert.equal(new Set(entries.map((r) => r.key)).size, total);
    if (!lists[list].award)
      assert.ok(
        entries.every(
          (r, i) => !i || r.source.rank >= entries[i - 1].source.rank,
        ),
      );
  }
  assert.equal(entriesFor("bbc").filter((r) => r.source.rank === 36).length, 2);
  assert.equal(rank("bbc", 1).show.cn, "火线");
  assert.equal(rank("wga", 1).show.cn, "黑道家族");
  assert.equal(rank("dft", 1).show.cn, "绝命毒师");
  assert.deepEqual(
    entriesFor("jp").map((r) => r.source.rank),
    Array.from({ length: 129 }, (_, i) => 129 - i),
  );
  const winners = filterSeries(library([]), { list: "kr", status: "winner" });
  assert.deepEqual(
    winners.map((r) => r.source.year),
    Array.from({ length: 22 }, (_, i) => 2026 - i),
  );
  assert.ok(
    [...entriesFor("jp"), ...entriesFor("kr")].every((r) =>
      r.show.ids.every(Boolean),
    ),
  );
  const reply = title("请回答1988");
  assert.match(
    badge(
      reply,
      reply.sources.find((a) => a.list === "kr"),
    ),
    /百想 第 52 届 提名/,
  );
  assert.equal(title("西洋古董洋果子店").ids[0], 1471928);
});

test("country and title search respect same-name dramas, original scripts and tied ranks", () => {
  const lib = library([]);
  for (const [region, count] of Object.entries({
    US: 442,
    GB: 119,
    JP: 154,
    KR: 113,
  })) {
    const rows = filterSeries(lib, { region });
    assert.equal(rows.length, count);
    assert.ok(rows.every((r) => r.show.ct === region));
  }
  assert.equal(
    filterSeries(lib, { region: "GB", query: "the office" })[0].show.cn,
    "办公室笑云",
  );
  assert.equal(
    filterSeries(lib, { region: "US", query: "the office" })[0].show.cn,
    "办公室",
  );
  assert.equal(
    filterSeries(lib, { query: "응답하라 1988" })[0].show.cn,
    "请回答1988",
  );
  assert.equal(
    filterSeries(lib, { query: "ブラッシュアップライフ" })[0].show.cn,
    "重启人生",
  );
  assert.equal(filterSeries(lib, { list: "bbc", query: "#36" }).length, 2);
  assert.notEqual(title("豪斯医生").id, title("国土安全").id);
});

test("a watched season counts once across lists, missing IDs and translated titles cannot create matches", () => {
  const bb = title("绝命毒师");
  const lib = seriesLibrary({
    ...blank(),
    synced: [
      mark(bb.ids[1]),
      mark(bb.ids[1]),
      { id: "0", title: bb.cn },
      { id: "999999999", title: bb.cn },
    ],
    syncedWishes: [mark(bb.ids[1]), mark(bb.ids[2])],
  });
  assert.equal(lib.count, 1);
  assert.equal(lib.matches, 1);
  assert.equal(lib.history.length, 1);
  assert.equal(lib.wishMatches, 1);
  assert.equal(lib.complete, 0);
  const state = lib.progress.get(bb.id);
  assert.deepEqual(
    filterSeries(lib, { plan: true }).map((r) => r.show.id),
    [bb.id],
  );
  assert.equal(nextSeason(rank("dft", 1), state), 1);
  assert.equal(nextSeason(rank("dft", 1), state, "wish"), 3);
  assert.equal(nextSeason(rank("dft", 1), state, "seen"), 2);
  assert.equal(
    filterSeries(lib, { list: "bbc", status: "wish" })[0].show.id,
    bb.id,
  );
  assert.equal(filterSeries(lib, { list: "rs", status: "seen" }).length, 0);
  assert.equal(filterSeries(library(bb.ids), { plan: true }).length, 0);
  assert.equal(library(bb.ids).complete, 1);
  const unmapped = shows.find((s) => !s.ids[0]);
  assert.match(subjectLink(unmapped, 1), /^https:\/\/search\.douban\.com\//);
  assert.match(subjectLink(bb, 2), /\/subject\/3586996\/$/);
});

test("season-restricted ranks and repeated award appearances never mark sibling seasons", () => {
  const tp = title("双峰"),
    jin = title("仁医"),
    yes = title("是，大臣 / 是，首相");
  const lib = library([tp.ids[0], jin.ids[0], yes.ids[4]]);
  assert.equal(scopeOf(rank("bbc", 13), lib.progress.get(tp.id)).seen, 0);
  assert.equal(nextSeason(rank("imdb", 221), lib.progress.get(tp.id)), 3);
  assert.equal(
    filterSeries(lib, { list: "jp", status: "seen" })[0].source.rank,
    63,
  );
  assert.equal(filterSeries(lib, { list: "jp", status: "seen" }).length, 1);
  assert.equal(scopeOf(rank("imdb", 164), lib.progress.get(yes.id)).seen, 0);
  assert.equal(scopeOf(rank("imdb", 194), lib.progress.get(yes.id)).seen, 1);
  assert.equal(seasonName(yes, 4), "是，首相 · S01");
  assert.equal(
    filterSeries(lib, { list: "jp", status: "multi" }).some(
      (r) => r.show === jin,
    ),
    false,
  );
});

test("episode picks prefer a familiar season; era and whole-show labels keep their original coordinates", () => {
  const bb = title("绝命毒师");
  const choice = tonight(library([bb.ids[4]]), null, () => 0.5);
  assert.equal(choice.show, bb);
  assert.equal(scopeName(bb, choice.source), "S05E14");
  assert.notEqual(tonight(library([bb.ids[4]]), bb.id).show, bb);
  const doctor = rank("rs", 82);
  assert.equal(scopeName(doctor.show, doctor.source), "2005 · S03E10");
  assert.match(subjectLink(doctor.show, doctor.source.season), /3691183/);
  const taxi = entriesFor("rs").find((r) => r.show.name === "Taxi");
  assert.match(scopeName(taxi.show, taxi.source), /^S02E/);
  assert.equal(nextSeason(taxi, library([]).progress.get(taxi.show.id)), 1);
});

test("tonight exhausts the current round before repeats, can stay spoiler-safe and restart from an exhausted pool", () => {
  const rows = entriesFor("rs").filter(
    (r) => !r.show.whole && r.show.ids[r.source.season - 1],
  );
  const known = rows.slice(0, 3);
  const lib = library(known.map((r) => r.show.ids[r.source.season - 1]));
  const used = [];
  const draw = () =>
    tonight(lib, used.at(-1), () => 0, { exclude: used, familiarOnly: true });
  for (let i = 0; i < known.length; i++) used.push(draw().show.id);
  assert.deepEqual(
    used,
    known.map((r) => r.show.id),
  );
  assert.ok(draw().show.id !== used.at(-1));
  assert.equal(
    tonight(library([]), null, () => 0, { familiarOnly: true }),
    undefined,
  );
  assert.ok(
    !used.includes(tonight(lib, null, () => 0, { exclude: used }).show.id),
  );
});

test("import preserves local season notes, dates, and film data without creating a false rewatch", () => {
  const bb = title("绝命毒师");
  const base = {
    ...blank(),
    seriesNotes: { [localKey(bb, 1)]: { date: "2019-10-03", note: "本机" } },
  };
  const synced = withDoubanLists(
    base,
    [
      {
        ...mark(bb.ids[0]),
        firstNote: { date: "2020-09-01", note: "初看" },
        rewatches: [{ date: "2022-05-09", note: "又看" }],
      },
      mark(bb.ids[2], ""),
    ],
    [],
    "test",
  );
  assert.deepEqual(synced.seriesNotes, base.seriesNotes);
  const archived = structuredClone(synced);
  const lib = seriesLibrary(synced);
  assert.deepEqual(
    lib.history.map((r) => [r.n, r.date, r.note]),
    [
      [1, "2022-05-09", "又看"],
      [1, "2019-10-03", "本机"],
      [3, "", ""],
    ],
  );
  assert.equal(lib.progress.get(bb.id).seen, 2);
  assert.deepEqual(synced, archived);
});

test("单集榜的看过筛选只认对应季，整剧条目不推断该季已看或未看", () => {
  const lib = library([2348189, 6952149]);
  assert.deepEqual(
    filterSeries(lib, { list: "rs", status: "seen" }).map((r) => r.show.cn),
    ["绝命毒师"],
  );
  assert.ok(
    !filterSeries(lib, { list: "rs", status: "unseen" }).some(
      (r) => r.show.whole,
    ),
  );
  assert.equal(filterSeries(lib, { list: "rs", status: "done" }).length, 1);
  assert.ok(
    filterSeries(lib, { status: "seen" }).some((r) => r.show.name === "Taxi"),
  );
});

test("全部收录按七榜轮流取剧，遇到跨榜、跨季和多届入选只展示一次，不赋予综合名次", () => {
  const rows = entriesFor("all");
  assert.deepEqual(
    rows.slice(0, 7).map(({ show }) => show.cn),
    [
      "火线",
      "黑道家族",
      "直到T恤干透",
      "你和其余的一切",
      "绝命毒师",
      "辛普森一家",
      "权力的游戏",
    ],
  );
  const union = new Set(
    Object.keys(lists).flatMap((list) =>
      entriesFor(list).map(({ show }) => show.id),
    ),
  );
  assert.equal(rows.length, union.size);
  assert.deepEqual(new Set(rows.map(({ show }) => show.id)), union);
  assert.ok(rows.every(({ source }) => !source));
  assert.equal(new Set(rows.map(({ key }) => key)).size, rows.length);
  assert.deepEqual(
    entriesFor().map(({ show }) => show.id),
    shows.map((show) => show.id),
  );
});

test("全部收录多榜优先按独立榜单数排序，不把同榜多季当作多榜", () => {
  const lib = library([]);
  const ordered = filterSeries(lib, { list: "all", sort: "sources" });
  const counts = ordered.map(
    ({ show }) => new Set(show.sources.map((source) => source.list)).size,
  );
  assert.deepEqual(
    counts,
    counts.slice().sort((a, b) => b - a),
  );
  const oneList = ordered.find(
    ({ show }) => show.sources.length > 1 && show.listCount === 1,
  );
  assert.ok(oneList);
  const multi = filterSeries(lib, {
    list: "all",
    sort: "sources",
    status: "multi",
  });
  assert.deepEqual(
    multi.map((r) => r.key),
    ordered.filter((r) => r.show.listCount > 1).map((r) => r.key),
  );
  assert.equal(entriesFor("all")[2].show.cn, "直到T恤干透");
});

test("混合书架的日剧有独立竖版海报，学院赏新剧和千年血战篇使用对应版本的横图", () => {
  const japan = entriesFor("all")
    .map(({ show }) => show)
    .filter((s) => s.ct === "JP");
  assert.equal(japan.length, 154);
  assert.deepEqual(
    japan.filter((s) => !s.poster).map((s) => s.cn),
    [],
  );
  assert.equal(new Set(japan.map((s) => s.poster)).size, japan.length);
  for (const [key, poster, back] of [
    [
      "db38462800",
      "maFkcu5ptwFzMhsKzJBltuJDRVy",
      "j9rHrq3mz0hHchk3EJksCco9LJW",
    ],
    ["db38246500", "goU5BxUsRn2w4lui9iw8DVOYaQJ", "xmYs8FLpfiPMaffQYKKfMz0HyU"],
    ["tv313552", "uZM8PIaimoRxQ3vYqzpZOifGE6Y", "jMo1WpRVfSdttH492fPxY2rQCyc"],
  ]) {
    const show = japan.find((s) => s.id === key);
    assert.equal(show.poster, poster);
    assert.equal(show.back, back);
  }
  assert.deepEqual(
    japan.filter((s) => s.year >= 2022 && !s.back).map((s) => s.cn),
    [],
  );
});
