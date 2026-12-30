import test from "node:test";
import assert from "node:assert/strict";
import {
  tmdbClient,
  downloadPoster,
  posterPath,
} from "../family/tmdb-client.mjs";
import {
  artFor,
  resolvePoster,
  choosePosters,
  search,
} from "../family/poster-match.mjs";
import { subject } from "../family/subject.mjs";
import { posterStore, lookupFields } from "../src/family/posters.js";
import { libraryFor } from "../src/family/library.js";
import { hostedHandler } from "../family/hosted-api.mjs";
import { webSync, webPage } from "../src/family/public-sync.js";
import { refreshShelf } from "../src/family/refresh.js";

const record = {
  title: "花样年华",
  medium: "film",
  aliases: ["In the Mood for Love"],
  year: 2000,
  id: "1234567",
};
const hint = {
  id: 843,
  title: "花样年华",
  original_title: "花樣年華",
  poster_path: "/confirmed.jpg",
  release_date: "2000-09-29",
};
function memory() {
  const state = new Map();
  return {
    getItem: (k) => state.get(k) ?? null,
    setItem: (k, v) => state.set(k, v),
  };
}
test("海报查询只发送影视匹配字段，支持按成员保存自选封面", () => {
  const storage = memory();
  const a = posterStore(libraryFor("aa", storage).settings);
  const b = posterStore(libraryFor("bb", storage).settings);
  assert.deepEqual(
    lookupFields({
      ...record,
      account: "aa",
      myRating: 5,
      date: "2000-01-01",
      firstNote: "private",
      status: "wish",
    }),
    {
      title: record.title,
      medium: "film",
      aliases: record.aliases,
      year: record.year,
    },
  );
  a.publish(record, { path: "/chosen.jpg", state: "found" }, { manual: true });
  a.publish(record, { path: "/default.jpg", state: "found" });
  assert.equal(a.current(record).path, "/chosen.jpg");
  assert.equal(b.current(record), null);
  assert.equal(a.current({ ...record, kind: "series" }), null);
  assert.equal(
    posterStore(libraryFor("aa", storage).settings).current(record).path,
    "/chosen.jpg",
  );
  a.publish(record, { path: "/default.jpg", state: "found" }, { force: true });
  assert.equal(a.current(record).path, "/default.jpg");
});

test("选用正确年份而非首个关键词命中；同名同年多版本不猜测", async () => {
  const run = (results) => resolvePoster(async () => ({ results }), record);
  assert.equal(
    (await run([{ ...hint, id: 333, release_date: "2023-01-01" }, hint])).id,
    843,
  );
  assert.equal((await run([hint, { ...hint, id: 501 }])).state, "review");
  assert.equal(
    (
      await run([
        { ...hint, title: "另一部电影", original_title: "Something else" },
      ])
    ).state,
    "review",
  );
  assert.equal(
    (await resolvePoster(() => assert.fail(), { ...record, year: null })).state,
    "review",
  );
});
test("简繁标题、原名、季名、跨季年份和中文同图的优先顺序", async () => {
  const input = {
    medium: "series",
    title: "西部世界 第二季",
    aliases: ["Westworld Season 2"],
    year: 2018,
  };
  const api = async (path) => {
    if (path === "search/tv")
      return {
        results: [
          {
            id: 63247,
            name: "西部世界",
            original_name: "Westworld",
            first_air_date: "2016-10-02",
          },
        ],
      };
    assert.equal(path, "tv/63247/season/2");
    return {
      season_number: 2,
      air_date: "2018-04-22",
      poster_path: "/exactSeason.jpg",
      images: { posters: [{ file_path: "/shared.jpg", iso_639_1: "zh" }] },
    };
  };
  assert.equal((await resolvePoster(api, input)).path, "/exactSeason.jpg");
  assert.equal(
    (await resolvePoster(api, { ...input, year: 2021 })).state,
    "review",
  );
  assert.equal(
    subject({
      ...input,
      title: "西部世界 第十一季",
      aliases: ["Westworld S11"],
    }).season,
    11,
  );
  assert.ok(subject({ ...input, aliases: ["Westworld S03"] }).uncertain);
  const opts = choosePosters(
    {
      posters: [
        { file_path: "/oneone.jpg", iso_639_1: "en" },
        { file_path: "/zhone.jpg", iso_639_1: "zh" },
      ],
    },
    "en",
  );
  assert.equal(opts[0].lang, "zh");
});

test("TMDB 只向固定域名发送凭证，拒绝任意资源与非图响应，限流后不再访问其他主机", async () => {
  const calls = [];
  const limited = tmdbClient("test-value", {
    transport: async (u, o) => {
      calls.push([new URL(u).hostname, o.headers.Authorization, o.redirect]);
      return new Response("", {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    },
  });
  await assert.rejects(
    () => limited("search/movie", { query: "test" }),
    (e) => e.retryAfter === 60,
  );
  assert.deepEqual(calls, [["api.tmdb.org", "Bearer test-value", "error"]]);
  await assert.rejects(() => limited("https://example.com/"), /无效/);
  await assert.rejects(
    () => artFor(limited, { type: "movie", id: 1, season: 3 }),
    /无效/,
  );
  await assert.rejects(() => search(limited, "invalid", "abc"), /片名/);
  for (const q of [
    "/a/../../poster.jpg",
    "//example.com/file.jpg",
    "/file.jpg?redirect",
    "/violate.svg",
    "/unicode字.jpg",
  ])
    assert.equal(posterPath(q), false);
  await assert.rejects(() =>
    downloadPoster("/valid.jpg", async (url, init) => {
      assert.equal(new URL(url).hostname, "image.tmdb.org");
      assert.ok(!init.headers?.Authorization);
      return new Response("<html>not art</html>", {
        headers: { "content-type": "text/html" },
      });
    }),
  );
});
test("本地批量查询结果不泄露成员信息，不覆盖用户手选项", async () => {
  const lib = libraryFor("viewer", memory());
  const store = posterStore(lib.settings, async (payload) => {
    assert.equal(payload.op, "cached");
    assert.deepEqual(payload.rows, [lookupFields(record)]);
    return { results: [{ state: "found", path: "/chosen.jpg" }] };
  });
  await store.warm(
    [{ ...record, firstNote: "SECRET", date: "2026-01-01" }],
    true,
    new AbortController().signal,
  );
  assert.equal(store.current(record).path, "/chosen.jpg");
  assert.equal(lib.read().synced.length, 0);
});

test("正式站同源接口不接受跨站请求，只转发指定的公开分组字段", async () => {
  let upstream;
  const handle = hostedHandler({
    gateway: { session: async () => ({ user: { id: "fixture" } }) },
    page: async (fields) => {
      upstream = fields;
      return { films: [] };
    },
  });
  const send = async (origin, payload) => {
    const resp = {
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      writeHead(n) {
        this.status = n;
      },
      end(body) {
        this.data = JSON.parse(body);
      },
    };
    await handle(
      {
        url: "/api/page",
        method: "POST",
        body: payload,
        headers: {
          origin,
          host: "family.example",
          "content-type": "application/json",
        },
      },
      resp,
    );
    return resp;
  };
  assert.equal((await send("https://other.example", {})).status, 403);
  assert.equal(upstream, undefined);
  const resp = await send("https://family.example", {
    owner: "fixture",
    account: "filmfan",
    list: "collect",
    start: 0,
    category: "movie",
    note: "ignored",
    endpoint: "https://wrong.example",
  });
  assert.equal(resp.status, 200);
  assert.equal(resp.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(upstream, {
    account: "filmfan",
    list: "collect",
    start: 0,
    category: "movie",
  });
  const fake = async () => Response.json(resp.data);
  assert.deepEqual(
    await webPage({ ...upstream, signal: new AbortController().signal }, fake),
    { films: [] },
  );
  await assert.rejects(
    () =>
      webPage(
        { ...upstream, account: "other", signal: new AbortController().signal },
        fake,
      ),
    /分页不一致/,
  );
});
test("正式站中途要求登录：保留原记录，检查第一页，从断点继续，不重复请求第二页", async () => {
  const db = new Map();
  const lib = libraryFor("viewer", {
    getItem: (k) => db.get(k),
    setItem: (k, v) => db.set(k, v),
    removeItem: (k) => db.delete(k),
  });
  const x = libraryFor("other", {
    getItem: (k) => db.get(k),
    setItem: (k, v) => db.set(k, v),
    removeItem: (k) => db.delete(k),
  });
  const a = { ...record, date: "2020-02-01" };
  lib.accept({
    state: "done",
    at: 1,
    account: "viewer",
    watched: [a],
    wishes: [],
  });
  const before = lib.settings.getItem("afterimage.v1.personal");
  const calls = [],
    status = [];
  let fail = true;
  const readPage = async ({ list, start }) => {
    calls.push([list, start]);
    if (list === "wish")
      return { films: [], total: 1, next: null, omitted: 0, expected: 0 };
    if (fail && start === 30) throw Error("要求登录");
    return {
      films: [start ? { ...a, id: "new" + start } : a],
      expected: 3,
      total: 3,
      omitted: 0,
      next: start < 30 ? start + 15 : null,
    };
  };

  const run = () =>
    refreshShelf(lib, {
      hosted: true,
      force: true,
      report: (v) => status.push(v),
      sync: (opts) => webSync({ ...opts, readPage, interval: 0 }),
    });
  await run();
  assert.equal(status.at(-1).state, "error");
  assert.match(status.at(-1).error, /第 3 页：要求登录/);
  assert.equal(lib.settings.getItem("afterimage.v1.personal"), before);
  assert.ok(lib.settings.getItem("sync.draft.v1"));
  assert.ok(!x.settings.getItem("sync.draft.v1"));
  fail = false;
  await run();
  assert.equal(status.at(-1).state, "done");
  assert.equal(lib.read().synced.length, 3);
  assert.ok(!lib.settings.getItem("sync.draft.v1"));
  assert.deepEqual(calls, [
    ["collect", 0],
    ["collect", 15],
    ["collect", 30],
    ["collect", 0],
    ["collect", 30],
    ["wish", 0],
  ]);
});
test("重新开始时第一页变了，废弃断点并按新列表读取，旧页不能混入", async () => {
  const { pageDraft } = await import("../src/family/checkpoint.js");
  const db = new Map(),
    lib = libraryFor("aa", {
      getItem: (k) => db.get(k),
      setItem: (k, v) => db.set(k, v),
      removeItem: (k) => db.delete(k),
    });
  const seen = [];
  function draft(prefix) {
    return pageDraft(
      lib,
      async (args) => {
        seen.push(args.start);
        return {
          films: [{ id: prefix + args.start }],
          next: args.start ? null : 15,
          expected: 16,
        };
      },
      0,
    );
  }
  for (const prefix of ["a", "b"]) {
    const d = draft(prefix);
    await d.readPage({ account: "aa", list: "collect", start: 0 });
    assert.equal(
      (await d.readPage({ account: "aa", list: "collect", start: 15 })).films[0]
        .id,
      prefix + "15",
    );
  }
  assert.deepEqual(seen, [0, 15, 0, 15]);
});

test("TMDB 发行日期可以确认影展年份，未确认不把不同年份同片名硬匹配", async () => {
  const other = { ...hint, release_date: "2002-05-12" };
  for (const accepted of [true, false]) {
    const resolve = async (path) =>
      path === "movie/843"
        ? {
            id: 843,
            release_dates: {
              results: [
                {
                  release_dates: [
                    { release_date: accepted ? "2000-10-20" : "2002-10-20" },
                  ],
                },
              ],
            },
          }
        : { results: [other] };
    const result = await resolvePoster(resolve, record);
    assert.equal(result.state, accepted ? "found" : "review");
  }
});
test("特别篇查询季零；更换海报两次仍可恢复原先已核对的海报", async () => {
  const item = await artFor(
    async (path) => {
      assert.equal(path, "tv/1973/season/0");
      return { season_number: 0, poster_path: "/special.jpg" };
    },
    { type: "tv", id: 1973, season: -1 },
  );
  assert.equal(item.posters[0].path, "/special.jpg");
  const store = posterStore(libraryFor("one", memory()).settings);
  store.publish(record, { checked: true, state: "found", path: "/exact.jpg" });
  store.publish(
    record,
    { state: "found", path: "/chosen1.jpg" },
    { manual: true, force: true },
  );
  store.publish(
    record,
    { state: "found", path: "/chosen2.jpg" },
    { manual: true, force: true },
  );
  assert.equal(store.current(record).fallback.path, "/exact.jpg");
  assert.ok(store.current(record).fallback.checked);
});
