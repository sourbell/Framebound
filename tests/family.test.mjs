import test from "node:test";
import assert from "node:assert/strict";
import { accountId } from "../src/family/account.js";

test("家庭入口接受豆瓣 ID 和主页、看过、想看链接，拒绝冒名域名和任意路径", () => {
  for (const input of [
    " cinema.21_1-2 ",
    "https://www.douban.com/people/cinema.21_1-2/",
    "https://movie.douban.com/people/cinema.21_1-2/collect?start=15",
    "https://movie.douban.com/people/cinema.21_1-2/wish#p",
  ]) {
    assert.equal(accountId(input), "cinema.21_1-2");
  }
  assert.equal(accountId("1234567"), "1234567");
  for (const invalid of [
    "",
    null,
    {},
    "foo/bar",
    "我爱电影",
    "https://movie.douban.com.evil.example/people/fan",
    "https://me@www.douban.com/people/test/",
    "https://localhost/people/test/",
    "https://www.douban.com/subject/123",
    "https://www.douban.com/people/abc/../def",
    "../me",
    "..",
    ".",
  ]) {
    assert.throws(() => accountId(invalid), /豆瓣 ID/);
  }
});

import { readPublicPage } from "../family/public-lists.mjs";
const origin = "https://movie.douban.com";
const page = (
  ids,
  {
    name = "cinefan",
    list = "collect",
    total = ids.length,
    start = 0,
    more = false,
    category = "",
  } = {},
) =>
  '<html><body><a href="/login">登录</a><h1>影迷' +
  (list === "collect" ? "看过" : "想看") +
  "的电影 (" +
  total +
  ')</h1><div id="db-usr-profile"><a href="/people/' +
  name +
  '/">主页</a></div>' +
  (category
    ? '<div class="tabs-more"><span class="gray">影片类型:</span><span class="lnk-tab-more">' +
      (category === "movie" ? "电影" : "电视") +
      "</span></div>"
    : "") +
  '<div class="grid-view">' +
  ids
    .map(
      (id) =>
        '<div class="item comment-item"><div class="pic"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p1500130254.webp"/></div><li class="title"><a href="' +
        origin +
        "/subject/" +
        id +
        '/"><em>片名' +
        id +
        '</em> / Alias</a></li><span class="date">2025-07-11</span><span class="rating4-t"></span><span class="comment">2025.09.18 重看 · 雨声</span></div>',
    )
    .join("") +
  "</div>" +
  (more
    ? '<div class="paginator"><span class="next"><a href="/people/' +
      name +
      "/" +
      list +
      "?start=" +
      (start + ids.length) +
      (category ? "&type=" + category : "") +
      '">后页</a></span></div>'
    : "") +
  "</body></html>";
const reply = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
test("未登录可按 ID 读取分页公开记录、保留条目编号、日期和重看，只返回整理后的数据", async () => {
  const result = await readPublicPage(
    { account: "cinefan", list: "collect", start: 0 },
    async (url, opts) => {
      assert.equal(
        new URL(url).origin + new URL(url).pathname,
        origin + "/people/cinefan/collect",
      );
      assert.equal(opts.credentials, "omit");
      assert.equal(opts.redirect, "manual");
      return reply(page([1291557], { total: 2, more: true }));
    },
  );
  assert.equal(result.expected, 2);
  assert.equal(result.next, 1);
  const [film] = result.films;
  assert.deepEqual(
    [
      film.id,
      film.title,
      film.date,
      film.myRating,
      film.poster,
      film.rewatches[0].note,
    ],
    ["1291557", "片名1291557", "2025-07-11", 4, "1/1500130254", "雨声"],
  );
  assert.ok(!JSON.stringify(result).includes("html"));
});

test("公开读取遇到登录、限流、非本人列表、页面结构缺失及页数不全时停止", async () => {
  const ask = (body) =>
    readPublicPage({ account: "cinefan", list: "collect" }, async () =>
      typeof body === "string" ? reply(body) : body,
    );
  for (const status of [302, 401, 403, 429])
    await assert.rejects(ask(reply("", status)), /限制|登录|验证/);
  await assert.rejects(ask(reply("", 404)), /ID|不存在/);
  await assert.rejects(ask("<html><body>需要登录</body></html>"), /登录|公开/);
  await assert.rejects(ask(page([101], { name: "another" })), /账号|ID/);
  await assert.rejects(ask(page([101], { list: "wish" })), /片单|类型/);
  await assert.rejects(ask(page([101], { total: 2 })), /不完整/);
  await assert.rejects(ask(page([101]).replace("(1)", "")), /核对|数量/);
  await assert.rejects(
    ask(page([]).replace('class="grid-view"', 'class="redirect"')),
    /公开|核对/,
  );
  assert.equal((await ask(page([]))).expected, 0);
});

import { syncPublicLists } from "../family/public-lists.mjs";
const fixture = (pages) => async (url, options) => {
  options.signal.throwIfAborted();
  const u = new URL(url),
    list = u.pathname.split("/").pop(),
    type = u.searchParams.get("type");
  const body = pages[[list, type, u.searchParams.get("start")].join(":")];
  if (!body) throw Error("Unexpected page: " + url);
  return typeof body === "string" ? reply(body) : body;
};
const allPage = (ids, list = "collect", total = ids.length) =>
  page(ids, { list, total, more: total > ids.length }).replace(
    '<div class="grid-view">',
    '<div class="tabs-more"><span class="gray">影片类型:</span><span class="lnk-tab-more">全部</span><div class="tabs-more-list"><a href="?type=movie">电影</a><a href="?type=tv">电视</a></div></div><div class="grid-view">',
  );
const batch = () => ({
  "collect:all:0": allPage([11, 21], "collect", 3),
  "collect:movie:0": page([11], { total: 2, category: "movie", more: true }),
  "collect:movie:1": page([12], { total: 2, start: 1, category: "movie" }),
  "collect:tv:0": page([21], { total: 1, category: "tv" }),
  "wish:all:0": page([31], { list: "wish" }),
});
test("按主页链接同步所有页，合并电影与剧集，完整看过和想看同时交付", async () => {
  const progress = [];
  const data = await syncPublicLists(
    "https://movie.douban.com/people/cinefan/collect",
    {
      request: fixture(batch()),
      interval: 0,
      progress: (r) => progress.push(r),
    },
  );
  assert.equal(data.account, "cinefan");
  assert.deepEqual(
    data.watched.map((r) => [r.id, r.medium]),
    [
      ["11", "film"],
      ["12", "film"],
      ["21", "series"],
    ],
  );
  assert.deepEqual(
    data.wishes.map((r) => r.id),
    ["31"],
  );
  assert.deepEqual(
    progress.filter((r) => r.list === "collect").at(-1).count,
    3,
  );
  assert.equal(progress.at(-1).list, "wish");
});

import { household } from "../family/household.mjs";
test("家庭版刷新或多次点击复用同一轮，任务按 ID 隔离；两张表读全之前不交付半份数据", async () => {
  const home = household({ request: fixture(batch()), interval: 0 });
  const job = home.start("cinefan");
  assert.equal(job, home.start("https://www.douban.com/people/cinefan/"));
  assert.equal(home.status("cinefan").state, "reading");
  assert.equal(home.status("cinefan").watched, undefined);
  assert.equal(home.status("friend"), null);
  await job;
  const done = home.status("cinefan");
  assert.equal(done.state, "done");
  assert.equal(done.watched.length, 3);
  assert.equal(done.wishes.length, 1);
  assert.equal(home.status("friend"), null);
});

test("限流和用户中断时保留上次完整记录，未成功的结果不污染第二位成员", async () => {
  const pages = batch();
  const home = household({ request: fixture(pages), interval: 0 });
  await home.start("cinefan");
  const complete = home.status("cinefan");
  pages["wish:all:0"] = reply("", 403);
  pages["collect:movie:0"] = page([18], {
    total: 2,
    category: "movie",
    more: true,
  });
  pages["collect:all:0"] = allPage([18, 21], "collect", 3);
  await home.start("cinefan", { force: true });
  const blocked = home.status("cinefan");
  assert.equal(blocked.state, "error");
  assert.match(blocked.error, /限制/);
  assert.deepEqual(blocked.watched, complete.watched);
  assert.deepEqual(blocked.wishes, complete.wishes);
  const sync = home.start("friend");
  home.stop("friend");
  await sync;
  assert.equal(home.status("friend").state, "stopped");
  assert.equal(home.status("friend").watched, undefined);
});

test("同步只通过本机同源请求启动，同步期间可查进度，非片单请求不会触发抓取", async (t) => {
  const { createFamilyServer } = await import("../family/server.mjs");
  const app = createFamilyServer({
    home: household({ request: fixture(batch()), interval: 0 }),
  });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port;
  const post = (op, id = "cinefan", origin = base) =>
    fetch(base + "/api/" + op, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ account: id }),
    });
  assert.equal(
    (await post("start", "cinefan", "https://evil.example")).status,
    403,
  );
  assert.equal(
    (await post("start", "https://example.com/people/cinefan/")).status,
    400,
  );
  assert.equal((await post("status")).status, 404);
  const r = await post("start");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  let status = await r.json();
  for (let i = 0; i < 20 && status.state === "reading"; i++) {
    await new Promise((r) => setTimeout(r, 5));
    status = await (await post("status")).json();
  }
  assert.equal(status.watched.length, 3);
  assert.equal(status.wishes.length, 1);
  assert.equal((await post("status", "other")).status, 404);
  assert.equal((await fetch(base + "/api/start")).status, 405);
  assert.equal((await fetch(base + "/.git/config")).status, 404);
});

test("短时间重开家庭书架读取已有结果，不再次翻完所有页面；允许手动刷新", async () => {
  const pages = batch(),
    home = household({ request: fixture(pages), interval: 0 });
  await home.start("cinefan");
  pages["wish:all:0"] = page([35], { list: "wish" });
  await home.start("cinefan");
  assert.equal(home.status("cinefan").wishes[0].id, "31");
  await home.start("cinefan", { force: true });
  assert.equal(home.status("cinefan").wishes[0].id, "35");
});

import { libraryFor } from "../src/family/library.js";
const memory = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
};
test("同一浏览器两人的收藏、私人札记和筛选互相独立，刷新不会清空札记", () => {
  const store = memory();
  const alice = libraryFor("alice", store),
    bob = libraryFor("bob", store);
  const snap = {
    account: "alice",
    state: "done",
    at: 100,
    watched: [{ id: "1", title: "一一", date: "2025-01-01" }],
    wishes: [],
  };
  alice.accept(snap);
  alice.settings.setItem(
    "afterimage.v1.personal",
    JSON.stringify({
      ...alice.read(),
      local: [{ key: "note-a", note: "雨夜" }],
    }),
  );
  alice.settings.setItem("afterimage.v1.seriesList", JSON.stringify("jp"));
  assert.equal(bob.settings.getItem("afterimage.v1.seriesList"), null);
  assert.equal(bob.read().synced.length, 0);
  assert.throws(() => bob.accept(snap), /账号/);
  bob.accept({
    ...snap,
    account: "bob",
    watched: [],
    wishes: [{ id: "3", title: "四月", date: "" }],
  });
  const reopened = libraryFor("alice", store);
  reopened.accept({
    ...snap,
    at: 101,
    watched: [...snap.watched, { id: "2", title: "二二", date: "" }],
  });
  assert.equal(reopened.read().local[0].note, "雨夜");
  assert.equal(reopened.read().synced.length, 2);
  assert.equal(bob.read().local.length, 0);
  assert.equal(bob.read().syncedWishes[0].id, "3");
  assert.equal(store.getItem("afterimage.v1.personal"), null);
});

test("中途失败可分辨是哪个列表、第几页，异常页面不能把旧数据覆盖为零", async () => {
  const data = batch();
  data["collect:movie:1"] = "<html><body>请登录后查看</body></html>";
  const home = household({ request: fixture(data), interval: 0 });
  await home.start("cinefan");
  const failed = home.status("cinefan");
  assert.equal(failed.state, "error");
  assert.match(failed.error, /看过.*电影.*第 2 页.*登录/);
  assert.equal(failed.watched, undefined);
});

test("游客页 15 个位置只展示 14 条时，核实当前页与下一页后继续，明确标出未展示数量", async () => {
  const shown = Array.from({ length: 14 }, (_, i) => i + 1);
  const grid = (html, p, total = 2) =>
    html.replace(
      '<div class="paginator">',
      '<div class="paginator"><span class="thispage" data-total-page="' +
        total +
        '">' +
        p +
        "</span>",
    );
  const first = grid(
    page(shown, { more: true, total: 16, category: "movie" }).replace(
      "start=14",
      "start=15",
    ),
    1,
  );
  const pages = {
    "collect:all:0": allPage(shown, "collect", 16),
    "collect:movie:0": first,
    "collect:movie:15": page([16], {
      category: "movie",
      total: 16,
      start: 15,
    }).replace(
      "</body>",
      '<div class="paginator"><span class="thispage" data-total-page="2">2</span></div></body>',
    ),
    "collect:tv:0": page([], { category: "tv" }),
    "wish:all:0": page([], { list: "wish" }),
  };
  const sync = () =>
    syncPublicLists("cinefan", { request: fixture(pages), interval: 0 });
  const d = await sync();
  assert.equal(d.watched.length, 15);
  assert.equal(d.watched.at(-1).id, "16");
  assert.deepEqual(d.unavailable, { collect: 1, wish: 0 });
  for (const bad of [
    first.replace("start=15", "start=30"),
    first.replace('">1</span>', '">2</span>'),
    first.replace('data-total-page="2"', 'data-total-page="4"'),
  ]) {
    pages["collect:movie:0"] = bad;
    await assert.rejects(sync, /核对|分页|完整/);
  }
});

test("只有新的完整结果可入库；公开页隐藏、返回空列表或减少记录时不自动删除", () => {
  const lib = libraryFor("tester", memory());
  const snapshot = {
    account: "tester",
    state: "done",
    at: 89,
    watched: [{ id: "1", title: "甲", date: "" }],
    wishes: [{ id: "2", title: "乙", date: "" }],
  };
  lib.accept(snapshot);
  assert.throws(
    () => lib.accept({ ...snapshot, state: "reading", at: 90 }),
    /完整/,
  );
  assert.throws(
    () => lib.accept({ ...snapshot, watched: [], at: 100 }),
    /减少/,
  );
  assert.throws(() => lib.accept({ ...snapshot, wishes: [], at: 100 }), /减少/);
  assert.throws(
    () =>
      lib.accept({
        ...snapshot,
        watched: [{ id: "2", date: "" }],
        wishes: [],
        at: 106,
      }),
    /减少/,
  );
  assert.equal(lib.read().syncedAt, 89);
  assert.equal(lib.read().syncedWishes.length, 1);
  const added = {
    ...snapshot,
    at: 102,
    wishes: [],
    watched: [...snapshot.watched, ...snapshot.wishes],
  };
  lib.accept(added);
  lib.accept({ ...snapshot, at: 85 });
  assert.equal(lib.read().synced.length, 2);
  lib.accept(
    { ...added, watched: added.watched.slice(0, 1), at: 110 },
    undefined,
    true,
  );
  assert.equal(lib.read().synced.length, 1);
});

import { openShelf } from "../src/family/session.js";
test("打开家庭版只记住选中的 ID，不会把另一标签页切到新成员；同一源的演示数据不混进来", () => {
  const shared = memory(),
    tab1 = memory(),
    tab2 = memory();
  shared.setItem("afterimage.v1.personal", JSON.stringify({ account: "demo" }));
  const a = openShelf(shared, tab1);
  assert.equal(a.current(), null);
  a.enter("https://www.douban.com/people/cinema/");
  const b = openShelf(shared, tab2);
  assert.equal(b.current(), "cinema");
  b.enter("second");
  assert.equal(a.current(), "cinema");
  assert.equal(b.current(), "second");
  assert.deepEqual(b.members(), ["second", "cinema"]);
  assert.equal(openShelf(shared, memory()).current(), "second");
  assert.equal(libraryFor(a.current(), shared).read().synced.length, 0);
});

test("浏览器仅在最后一页后合并；刷新优先用近期的完整片库，失败后不反复请求", async () => {
  const { refreshShelf } = await import("../src/family/refresh.js");
  const library = libraryFor("north", memory()),
    calls = [],
    steps = [];
  const done = {
    account: library.account,
    state: "done",
    at: Date.now(),
    watched: [{ id: "1", title: "甲", date: "" }],
    wishes: [],
  };
  const api = async (op) => {
    calls.push(op);
    assert.equal(library.read().synced.length, 0);
    return op === "start"
      ? { account: "north", state: "reading", progress: { page: 1 } }
      : done;
  };
  const options = { api, report: (v) => steps.push(v), interval: 0 };
  await refreshShelf(library, options);
  assert.deepEqual(calls, ["start", "status"]);
  assert.equal(steps.at(-1).state, "done");
  assert.equal(library.read().synced.length, 1);
  await refreshShelf(library, options);
  assert.equal(calls.length, 2);
  const gated = { account: "north", state: "error", error: "请先登录" };
  await refreshShelf(library, {
    ...options,
    force: true,
    api: async () => gated,
  });
  assert.equal(steps.at(-1).state, "error");
  await refreshShelf(library, options);
  assert.equal(calls.length, 2);
  assert.equal(library.read().syncedAt, done.at);
});

test("独立网页不反复加载被拒的豆瓣海报；同一作品有已核对的榜单封面时保留原图", async () => {
  const { availableArtwork } = await import("../src/family/art.js");
  const exact = "https://image.tmdb.org/t/p/w342/art.jpg";
  const blocked =
    "https://img1.doubanio.com/view/photo/s_ratio_poster/public/p1234567.webp";
  assert.deepEqual(
    [blocked, exact, blocked.replace(".webp", ".jpg")].filter(availableArtwork),
    [exact],
  );
  assert.deepEqual([blocked].filter(availableArtwork), []);
});

test("浏览器同步遇到本机空间不足时显示错误，旧片库和两个人的札记都不能丢", async () => {
  const { refreshShelf } = await import("../src/family/refresh.js");
  const store = memory(),
    alice = libraryFor("one", store),
    bob = libraryFor("two", store);
  const complete = {
    account: "one",
    state: "done",
    at: 1234,
    watched: [{ id: "1", title: "甲", date: "" }],
    wishes: [],
  };
  alice.accept(complete);
  bob.accept({ ...complete, account: "two" });
  for (const home of [alice, bob])
    home.settings.setItem(
      "afterimage.v1.personal",
      JSON.stringify({ ...home.read(), local: [{ note: home.account }] }),
    );
  const before = [alice.read(), bob.read()];
  store.setItem = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  let result;
  await refreshShelf(alice, {
    force: true,
    api: async () => ({ ...complete, at: 5678 }),
    report: (s) => {
      result = s;
    },
  });
  assert.equal(result.state, "error");
  assert.match(result.error, /空间不足/);
  assert.deepEqual([alice.read(), bob.read()], before);
});

test("手动刷新时即使旧片库还新，重开页面也会接回正在读的同一任务，不会再发起第二次同步", async () => {
  const { refreshShelf } = await import("../src/family/refresh.js");
  const lib = libraryFor("home", memory());
  const done = {
    state: "done",
    account: "home",
    watched: [],
    wishes: [],
    at: Date.now() - 100,
  };
  lib.accept(done);
  const log = [],
    controller = new AbortController();
  const api = async (op) => {
    log.push(op);
    return op === "start"
      ? { account: "home", state: "reading" }
      : {
          ...done,
          at: done.at + 1,
          wishes: [{ id: "3", title: "新", date: "" }],
        };
  };
  await refreshShelf(lib, {
    api,
    force: true,
    interval: 0,
    report: (s) => {
      if (s.state === "reading") controller.abort();
    },
    signal: controller.signal,
  });
  await refreshShelf(lib, { api, interval: 0, report: () => {} });
  assert.deepEqual(log, ["start", "status"]);
  assert.equal(lib.read().syncedWishes.length, 1);
});

test("服务端轮询不重复发送整份旧片库，只有两张表完整读取后才返回个人条目", async (t) => {
  const { createFamilyServer } = await import("../family/server.mjs");
  const pages = batch();
  const home = household({ request: fixture(pages), interval: 1 });
  await home.start("cinefan");
  const app = createFamilyServer({ home });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port;
  const post = async (op) =>
    (
      await fetch(base + "/api/" + op, {
        method: "POST",
        headers: { "content-type": "application/json", origin: base },
        body: JSON.stringify({ account: "cinefan", force: true }),
      })
    ).json();
  pages["wish:all:0"] = reply("", 403);
  const start = await post("start");
  assert.equal(start.state, "reading");
  assert.ok(!("watched" in start));
  assert.ok(!("wishes" in start));
  await home.start("cinefan");
  const denied = await post("status");
  assert.equal(denied.state, "error");
  assert.equal(denied.watched, undefined);
  assert.equal(home.status("cinefan").watched.length, 3);
});

test("两人以外的错误输入不会挤掉正在同步的家庭成员，也不无限保存以往的公开片库", async () => {
  const mock = async (url) => {
    const [, , name, list] = url.pathname.split("/");
    return reply(page([list === "collect" ? 10 : 31], { name, list }));
  };
  const home = household({ request: mock, interval: 0 });
  const lan = home.start("lan"),
    qing = home.start("qing");
  assert.throws(() => home.start("other"), /正在|两人/);
  assert.equal(home.status("other"), null);
  await Promise.all([lan, qing]);
  await home.start("other");
  assert.equal(home.status("lan"), null);
  assert.equal(home.status("qing").state, "done");
  assert.equal(home.status("other").state, "done");
});

test("切换时错误的存储内容必须停止恢复，不能以其他 ID 的名义打开一份旧片库", () => {
  const storage = memory(),
    tab = memory();
  const a = libraryFor("north", storage),
    b = libraryFor("south", storage);
  b.accept({
    account: "south",
    state: "done",
    at: 11,
    watched: [],
    wishes: [],
  });
  storage.setItem(
    a.prefix + "afterimage.v1.personal",
    b.settings.getItem("afterimage.v1.personal"),
  );
  assert.throws(() => a.read(), /不符/);
  assert.throws(() => a.settings.getItem("afterimage.v1.personal"), /不符/);
  assert.equal(openShelf(storage, tab).current(), null);
});

test("两份片单有一份确实为空时也能打开，只有明确的零条说明才接受缺少网格的公开页面", async () => {
  const empty = page([], { list: "wish" }).replace(
    '<div class="grid-view"></div>',
    '<div id="content"><div class="article"><p class="ul">还没有想看的电影</p></div></div>',
  );
  const data = await syncPublicLists("cinefan", {
    request: fixture({ ...batch(), "wish:all:0": empty }),
    interval: 0,
  });
  assert.equal(data.watched.length, 3);
  assert.deepEqual(data.wishes, []);
  for (const bad of [
    empty.replace("(0)", "(2)"),
    empty.replace("还没有想看的电影", "请登录"),
    empty.replace("还没有想看的电影", ""),
  ]) {
    await assert.rejects(
      readPublicPage({ account: "cinefan", list: "wish" }, async () =>
        reply(bad),
      ),
    );
  }
});

test("家庭入口禁止嵌在其他站点并限制脚本和片库请求到本机；不能浏览服务配置", async (t) => {
  const { createFamilyServer } = await import("../family/server.mjs");
  const app = createFamilyServer();
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port;
  const r = await fetch(base + "/");
  assert.match(
    r.headers.get("content-security-policy") || "",
    /frame-ancestors 'none'/,
  );
  assert.match(r.headers.get("content-security-policy"), /connect-src 'self';/);
  assert.match(r.headers.get("content-security-policy"), /script-src 'self';/);
  for (const file of [
    "/family/server.mjs",
    "/.env",
    "/service-worker.js",
    "/manifest.json",
    "/assets/%2e%2e%2f.env",
    "/src/runtime.js",
  ])
    assert.equal((await fetch(base + file)).status, 404);
});

test("未入榜也可按日期单独写札记，同一条目重看、切换账号、重新同步后互不影响", async () => {
  const { subjectDiary } = await import("../src/collection.js");
  const store = memory(),
    a = libraryFor("night", store),
    b = libraryFor("day", store);
  const film = {
    id: "82000001",
    title: "长夜",
    date: "2024-09-09",
    rewatches: [{ date: "2026-12-30", note: "公开记录" }],
  };
  const data = {
    account: "night",
    state: "done",
    at: 10,
    watched: [film],
    wishes: [],
  };
  a.accept(data);
  b.accept({ ...data, account: "day" });
  const entries = (lib) => subjectDiary(lib.read().local)(lib.read().synced[0]);
  const [second, first] = entries(a);
  a.saveNote(first, "初看甲");
  b.saveNote(first, "初看乙");
  a.saveNote(second, "重看甲");
  a.accept({ ...data, at: 12 });
  assert.deepEqual(
    entries(a).map((x) => x.note),
    ["重看甲", "初看甲"],
  );
  assert.deepEqual(
    entries(b).map((x) => x.note),
    ["公开记录", "初看乙"],
  );
  assert.throws(() => a.saveNote(first, "不再匹配"), /更新/);
  assert.throws(() => a.saveNote({ ...second, id: "2" }, "别的电影"), /更新/);
  a.saveNote(entries(a)[0], "");
  assert.deepEqual(
    entries(a).map((x) => x.note),
    ["公开记录", "初看甲"],
  );
});
