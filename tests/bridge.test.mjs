import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { parseHTML } from "linkedom";

const script = file => readFile(new URL("../public/" + file, import.meta.url), "utf8");
const manifest = JSON.parse(await script("manifest.json"));
const [mark, content, worker, frame] = await Promise.all([
  script("douban-mark.js"), script("douban.js"), script("service-worker.js"), script("bridge.js"),
]);
const origin = "https://movie.douban.com";
const base = "chrome-extension://abc/";
const source = { id: "abc", tab: { id: 13 }, frameId: 1, url: base + "index.html" };
const me = '<div id="db-global-nav"><div class="top-nav-info"><a href="https://www.douban.com/people/cinefan/">个人主页</a></div></div>';
const mineNav = '<div id="db-global-nav"><div class="top-nav-info"><a href="/mine/">个人主页</a></div></div>' +
  '<div id="db-nav-movie"><div class="nav-secondary"><a href="/mine">我看</a></div></div>';
const minePage = (...links) => mineNav + '<div id="db-usr-profile"><ul>' +
  links.map(url => '<li><a href="' + url + '">看过</a></li>').join("") +
  '</ul></div><aside><a href="/people/other/collect">好友看过</a></aside>';
const mine = minePage("/people/cinefan/collect");
const film = (id, title, date) =>
  '<div class="item"><li class="title"><a href="https://movie.douban.com/subject/' +
  id + '/">' + title + '</a></li><li class="intro">2000-05-20(戛纳) / 中国香港</li><span class="date">' +
  date + "</span></div>";
const first = film(123, "<em>花样年华</em> / 花樣年華 / In the Mood for Love", "2026-06-28");
const last = film(456, "一一", "2024-02-29");
const page = (html, next = "", total = 1) => me + '<div class="grid-view">' + html +
  '</div><div class="paginator"><span class="thispage" data-total-page="' + total +
  '"></span><span class="next">' + (next ? '<a href="' + next + '">后页</a>' : "") + "</span></div>";

// Three isolated realms wired together like the runtime, worker and tab.
// No browser, accounts, persisted state or external requests.
function run(responses = [], path = "/framebound", topNav = "") {
  const { document } = parseHTML('<html><body>'+topNav+'<nav id="db-nav-movie"><div class="nav-secondary"><ul></ul></div></nav></body></html>');
  let toTab, toWorker, action, opened, stopped = false;
  // linkedom doesn't implement the browser's document stream. Model its
  // lifecycle separately: creating a frame alone doesn't imply a first paint.
  const stream = [];
  let focused;
  const create = document.createElement.bind(document);
  document.createElement = (...args) => {
    const node = create(...args);
    if (node.localName === "iframe") node.focus = () => { focused = node; };
    return node;
  };
  document.open = () => {
    stream.push("open");
    document.replaceChildren();
  };
  document.write = html => {
    stream.push("write");
    assert.match(html, /^<!doctype html>/i);
    document.replaceChildren(parseHTML(html).document.documentElement);
  };
  document.close = () => { stream.push("close"); };
  const calls = [], requests = [];
  const runtime = { id: source.id, getURL: file => base + file, getManifest: () => manifest };
  const listener = setter => ({ addListener: setter });
  const forward = (handler, message, sender) => new Promise(resolve => {
    if (!handler(message, sender, resolve)) resolve(undefined);
  });
  const fetch = async (path, opts) => {
    calls.push(path);
    requests.push({ path, ...opts, method: opts.method || "GET" });
    assert.equal(opts.credentials, "same-origin");
    assert.equal(opts.cache, "no-store");
    if (path.startsWith("/subject/") && opts.method !== "POST") {
      assert.equal(opts.redirect, "manual");
      assert.equal(opts.referrerPolicy, "no-referrer");
    }
    const body = responses.shift();
    assert.notEqual(body, undefined, "Unexpected request to " + path);
    if (typeof body === "function") return body(opts.signal);
    const status = typeof body === "number" ? body : 200;
    return { url: new URL(path, origin).href, status, ok: status === 200, text: async () => body };
  };
  const host = { stop: () => { stopped = true; } };
  host.top = host;
  const location = new URL(path, origin);
  const replacements = [];
  const history = {
    state: {},
    replaceState(state, title, url) {
      assert.equal(state, this.state);
      location.href = new URL(url, location).href;
      replacements.push(location.href);
    },
  };
  vm.runInNewContext(mark + "\n;" + content, {
    window: host, location, history, document, URL, URLSearchParams, fetch, AbortController, AbortSignal,
    setTimeout: cb => setTimeout(cb, 0), clearTimeout,
    chrome: { runtime: { ...runtime, onMessage: listener(cb => { toTab = cb; }) } },
  });
  vm.runInNewContext(worker, {
    chrome: {
      runtime: { ...runtime, onMessage: listener(cb => { toWorker = cb; }) },
      action: { onClicked: listener(cb => { action = cb; }) },
      tabs: {
        create({ url }) { opened = url; },
        sendMessage(id, message, options) {
          assert.equal(id, 13);
          assert.equal(options.frameId, 0);
          return forward(toTab, message, { id: runtime.id });
        },
      },
    },
  });
  const window = {};
  const post = (message, sender = source) => forward(toWorker, message, sender);
  vm.runInNewContext(frame, {
    window, location: { protocol: "chrome-extension:" }, crypto,
    chrome: { runtime: { ...runtime, sendMessage: post } },
    setTimeout: cb => setTimeout(cb, 0), clearTimeout,
  });
  action();
  return { api: window.criterionBridge, document, calls, requests, post, stopped, opened, stream, focused, replacements };
}

test("extension name, toolbar and standalone page share the Framebound brand", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.equal(manifest.name, "帧藏 · Framebound");
  assert.equal(manifest.short_name, "Framebound");
  assert.equal(manifest.action.default_title, "打开" + manifest.name);
  assert.equal(parseHTML(html).document.title, manifest.name);
});

test("atlas replaces the redirect page with a finished document without aborting first paint", () => {
  for (const route of ["/framebound", "/framebound/"]) {
    const atlas = run([], route, '<script>location.href="/"</script>');
    assert.deepEqual(atlas.replacements, []);
    assert.equal(atlas.stopped, false);
    assert.deepEqual(atlas.stream, ["open", "write", "close"]);
    assert.equal(atlas.document.querySelector("script, nav"), null);
    assert.equal(atlas.document.title, manifest.name);
    assert.equal(atlas.document.querySelector("iframe").title, atlas.document.title);
    assert.equal(atlas.focused, atlas.document.querySelector("iframe"));
    assert.equal(atlas.document.querySelectorAll("body > iframe").length, 1);
    assert.equal(atlas.document.querySelector("iframe").src, base + "index.html");
  }
});

test("legacy bookmarks switch to Framebound in place with their query and fragment intact", () => {
  for (const route of ["/criterion", "/criterion/"]) {
    const suffix = "?film=1317&from=a%2Fb#notes";
    const atlas = run([], route + suffix);
    assert.deepEqual(atlas.replacements, [origin + "/framebound" + suffix]);
    assert.deepEqual(atlas.stream, ["open", "write", "close"]);
    assert.equal(atlas.document.querySelector("iframe").src, base + "index.html");
    assert.deepEqual(atlas.calls, []);
  }
});

test("route opens packaged UI, nav link leaves other Douban pages intact", () => {
  const atlas = run();
  assert.equal(atlas.opened, origin + "/framebound");
  assert.equal(atlas.document.querySelector("iframe").src, base + "index.html");
  assert.deepEqual(atlas.calls, []);
  for (const path of ["/", "/framebound/extra", "/criterion/extra", "/framebound2", "/criterion2"]) {
    const home = run([], path);
    assert.equal(home.focused, undefined);
    assert.deepEqual(home.stream, []);
    assert.deepEqual(home.replacements, []);
    assert.equal(home.stopped, false);
    assert.equal(home.document.querySelector(".nav-secondary a").href, origin + "/framebound");
    assert.deepEqual(home.calls, []);
  }
});

test("global navigation adds a single independent shortcut immediately after 豆品", () => {
  const nav = '<div id="db-global-nav"><div class="global-nav-items"><ul>' +
    '<li><a>电影</a></li><li><a href="https://market.douban.com/">豆品</a></li>' +
    '<li><a>更多</a></li></ul></div></div>';
  const { document, calls } = run([], "/subject/1291557/", nav);
  assert.deepEqual(Array.from(document.querySelectorAll(".global-nav-items li"), el=>el.textContent),
    ["电影", "豆品", manifest.name, "更多"]);
  const shortcut = document.querySelector("[data-afterimage-nav]");
  assert.equal(shortcut.href, origin + "/framebound");
  assert.equal(shortcut.target, "_blank");
  assert.equal(document.querySelector(".nav-secondary a"), null);
  assert.deepEqual(calls, []);
});

test("bridge is absent on localhost, and only the packaged frame can request records", async () => {
  const window = {};
  vm.runInNewContext(frame, { window, location: { protocol: "http:" } });
  assert.equal(window.criterionBridge, undefined);
  const { post, calls } = run();
  for (const override of [{ url: origin + "/" }, { frameId: 0 }, { id: "unknown" }]) {
    assert.equal(await post({ channel: "criterion:sync", operation: "identity" }, { ...source, ...override }), undefined);
  }
  assert.deepEqual(calls, []);
});

const summary = '<div id="link-report-intra" class="indent">' +
  '<span property="v:summary">\n　　第一段 &amp; 两位主角。 <br/>　　第二段。' +
  '<script>unsafe()</script><a class="copyright">©豆瓣</a></span></div>';

test("synopsis requests only a numeric subject id and returns just the complete plain text", async () => {
  const { api, calls } = run([
    me + '<aside class="all hidden">误选内容</aside>' + summary,
    '<section id="link-report"><span class="short" property="v:summary">截断…</span>' +
    '<span class="all hidden"><p>开场。</p><p>结尾。</p><a class="collapse">收起</a></span></section>',
    '<div id="link-report-intra"><span property="v:summary">简介。<br>© 豆瓣 版权所有</span></div>',
  ]);
  for (const id of ["", "0", "-1", "123?a", "../mine", "123/", "123456789012345", 123, ["123"]])
    await assert.rejects(api.synopsis(id), /编号/);
  assert.deepEqual(calls, []);
  assert.equal(await api.synopsis("123"), "第一段 & 两位主角。\n第二段。");
  assert.equal(await api.synopsis("456"), "开场。\n结尾。");
  assert.equal(await api.synopsis("789"), "简介。");
  assert.deepEqual(calls, ["/subject/123/", "/subject/456/", "/subject/789/"]);
});

test("synopsis distinguishes empty entries from verification, wrong films, and transient failures", async () => {
  const response = (url) => () => ({ ok: true, status: 200, url, text: async () => summary });
  for (const body of [404, 410, '<div id="link-report-intra"></div>', '<meta property="og:url" content="/subject/123">'])
    assert.equal(await run([body]).api.synopsis("123"), "");
  for (const body of [
    403, 429, '<input name="captcha-solution">', () => ({ type: "opaqueredirect", status: 0 }),
    response("https://example.com/subject/123/"), response(origin + "/sorry/"),
  ]) await assert.rejects(run([body]).api.synopsis("123"), { code: "blocked" });
  for (const body of [
    500, me, '<aside class="all hidden">评论</aside>', response(origin + "/subject/321/"),
    '<meta property="og:url" content="/subject/987/">' + summary,
    () => { throw new TypeError("network"); },
  ]) await assert.rejects(run([body]).api.synopsis("123"));
});

test("synopsis cannot take over an active sync or reset its pagination cursor", async () => {
  let finish;
  const { api, post, calls } = run([
    me, page(first, "?start=1", 2),
    () => new Promise(resolve => { finish = resolve; }), page(last, "", 2),
  ]);
  const request = { channel: "criterion:sync", operation: "page", request: "sync", slug: "cinefan" };
  assert.equal((await post({ ...request, start: 0 })).value.next, 1);
  const synopsis = api.synopsis("123");
  assert.equal((await post({ ...request, start: 1 })).value.films[0].title, "一一");
  finish({ ok: true, status: 200, url: origin + "/subject/123/", text: async () => summary });
  assert.equal(await synopsis, "第一段 & 两位主角。\n第二段。");
  assert.equal(calls.length, 4);
});

test("an invalidated archive reports a reconnect action, never repeats a wish", async () => {
  for (const mode of ["throw", "reject", "missing", "no receiver", "empty reply", "old worker"]) {
    const window = {};
    let attempts = 0;
    const runtime = { id: source.id, sendMessage() {
      attempts++;
      const stale = new Error("Extension context invalidated.");
      if (mode === "throw") throw stale;
      if (mode === "no receiver") throw new Error("Could not establish connection. Receiving end does not exist.");
      if (mode === "empty reply") return undefined;
      if (mode === "old worker") return { error: "与豆瓣页面的连接已断开，请刷新图谱后重试。" };
      return Promise.reject(stale);
    }};
    vm.runInNewContext(frame, { window, location: { protocol: "chrome-extension:" }, chrome: { runtime } });
    if (mode === "missing") delete runtime.id;
    const reconnect = { code: "reload", message: /刷新/ };
    await assert.rejects(window.criterionBridge.mark("cinefan", "37247238", "wish"), reconnect, mode);
    assert.equal(attempts, mode === "missing" ? 0 : 1);
    await assert.rejects(window.criterionBridge.currentUser(), reconnect, mode);
  }
});

test("a disconnected parent asks the packaged frame to refresh the entire tab", async () => {
  let receive;
  vm.runInNewContext(worker, { chrome: {
    action: { onClicked: { addListener() {} } },
    runtime: { id: source.id, getURL: file => base + file, onMessage: { addListener: cb => { receive = cb; } } },
    tabs: { sendMessage: async () => { throw new Error("Receiving end does not exist."); } },
  }});
  const result = await new Promise(reply => receive({ channel: "criterion:sync", operation: "mark" }, source, reply));
  assert.equal(result.code, "reload");
});

test("a stale content script reports a reload request for unsupported operations", async () => {
  const window = {};
  vm.runInNewContext(frame, { window, location: { protocol: "chrome-extension:" },
    chrome: { runtime: { id: source.id, sendMessage: async () => ({ error: "未能识别豆瓣「看过」页面，未替换本地记录。" }) } },
  });
  await assert.rejects(window.criterionBridge.synopsis("123"), { code: "reload" });
  await assert.rejects(window.criterionBridge.mark("cinefan", "123", "wish"), { code: "reload" });
  await assert.rejects(window.criterionBridge.currentUser(), error => !error.code);
});

test("two pages return only title, aliases, date, year, numeric subject id and progress", async () => {
  const { api, calls } = run([me, me, page(first, "?start=1", 2), page(last, "", 2)]);
  assert.equal(await api.currentUser(), "cinefan");
  const progress = [];
  const result = await api.sync("cinefan", p => progress.push(p));
  assert.deepEqual(structuredClone(result), [
    { id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000 },
    { id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000 },
  ]);
  assert.deepEqual(structuredClone(progress), [{ page: 1, total: 2, count: 1 }, { page: 2, total: 2, count: 2 }]);
  assert.equal(calls.at(-1), "/people/cinefan/collect?start=1&sort=time&mode=grid");
});

test("a 200 response that stays on /mine identifies the owner and rechecks it before syncing", async () => {
  const { api, calls } = run([
    mineNav, mine, mineNav, minePage(origin + "/people/cinefan/collect"),
    page(first).replace(me, mineNav),
  ]);
  assert.equal(await api.currentUser(), "cinefan");
  const result = await api.sync("cinefan");
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "123");
  assert.deepEqual(calls, ["/", "/mine", "/", "/mine", "/people/cinefan/collect?start=0&sort=time&mode=grid"]);
});

test("conflicting profiles, off-site links and friends' lists cannot authorize synchronization", async () => {
  for (const [profile, slug] of [
    [minePage("/people/cinefan/collect", "/people/other/collect"), "cinefan"],
    [minePage("https://example.org/people/cinefan/collect"), "cinefan"],
    [minePage(), "other"],
    [mine, "other"],
  ]) {
    const { api, calls } = run([mineNav, profile]);
    await assert.rejects(api.sync(slug), /账号|识别|登录/);
    assert.deepEqual(calls, ["/", "/mine"]);
  }
});

test("a missing date stays unknown without dropping the film or truncating later pages", async () => {
  const undated = first.replace('<span class="date">2026-06-28</span>', "");
  const { api, calls } = run([me, page(undated, "?start=1", 2), page(last, "", 2)]);
  const progress = [];
  const result = await api.sync("cinefan", p => progress.push(p.count));
  assert.deepEqual(Array.from(result, f => [f.id, f.date]), [["123", ""], ["456", "2024-02-29"]]);
  assert.deepEqual(progress, [1, 2]);
  assert.equal(calls.at(-1), "/people/cinefan/collect?start=1&sort=time&mode=grid");
});

test("logged out, empty account, and changed identity have distinct outcomes", async () => {
  assert.equal(await run(['<nav id="db-global-nav"><a href="/login">登录</a></nav>']).api.currentUser(), null);
  assert.equal((await run([me, page("<h1>我看过的电影(0)</h1>")]).api.sync("cinefan")).length, 0);
  const { api, calls } = run([me]);
  await assert.rejects(api.sync("other"), /豆瓣账号/);
  assert.deepEqual(calls, ["/"]);
});

test("rate limits, malformed pages, repeated records and untrusted pagination fail closed", async () => {
  for (const [responses, error] of [
    [[403], /访问/], [[429], /访问/], [["<html></html>"], /识别/],
    [[page(first, "", 2)], /不完整/],
    [["<h1>我看过的电影 (1,800)</h1>" + page(first)], /不完整/],
    [[page(first, "?start=1", 2), page(first, "", 2)], /同步期间/],
    [[page(first, "https://example.org/?start=1")], /识别/],
    [[page(first, "?start=0")], /识别/],
    [[page(first).replace("cinefan", "other")], /豆瓣账号/],
  ]) {
    const { api } = run([me, ...responses]);
    await assert.rejects(api.sync("cinefan"), error);
  }
});

test("abort cancels in-flight reading and never returns a partial list", async () => {
  const controller = new AbortController();
  const { api, calls } = run([me, signal => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    controller.abort();
  })]);
  await assert.rejects(api.sync("cinefan", undefined, controller.signal), { name: "AbortError" });
  assert.equal(calls.length, 2);
});

test("syncAll checks the same owner and paginates watched and wished separately", async () => {
  const wished = film(789, "牯岭街少年杀人事件", "2025-08-03");
  const { api, calls } = run([me, page(first), me, page(last, "?start=1", 2), page(wished, "", 2)]);
  const progress = [];
  const { watched, wishes } = await api.syncAll("cinefan", p => progress.push(p));
  assert.deepEqual(Array.from(watched, r => r.id), ["123"]);
  assert.deepEqual(Array.from(wishes, r => r.id), ["456", "789"]);
  assert.deepEqual(structuredClone(progress), [
    { page: 1, total: 1, count: 1, list: "collect" },
    { page: 1, total: 2, count: 1, list: "wish" },
    { page: 2, total: 2, count: 2, list: "wish" },
  ]);
  assert.deepEqual(calls, [
    "/", "/people/cinefan/collect?start=0&sort=time&mode=grid",
    "/", "/people/cinefan/wish?start=0&sort=time&mode=grid",
    "/people/cinefan/wish?start=1&sort=time&mode=grid",
  ]);
});

test("empty lists need an explicit zero count and don't masquerade as a missing page", async () => {
  const empty = page("<h1>我想看的电影 (0)</h1>");
  const { api } = run([me, page(first), me, empty]);
  const result = await api.syncAll("cinefan");
  assert.equal(result.watched.length, 1);
  assert.equal(result.wishes.length, 0);
  await assert.rejects(run([me, page(first), me, page("")]).api.syncAll("cinefan"), /想看/);
});

test("a failed wish list or changed owner rejects the entire import", async () => {
  for (const [responses, error] of [
    [[me.replace("cinefan", "other")], /账号/],
    [[me, 429], /限制/],
    [[me, page(last, "/people/cinefan/collect?start=1", 2)], /想看/],
    [[me, page(last.replace("movie.douban.com", "example.org"))], /想看/],
    [[me, page(first)], /同步期间/],
    [[me, page(last, "?start=1", 2), page(first.replace("123/", "789/"), "", 3)], /分页/],
    [[me, '<h1>想看的电影 (2)</h1>' + page(last)], /不完整/],
  ]) {
    const { api } = run([me, page(first), ...responses]);
    await assert.rejects(api.syncAll("cinefan"), error);
  }
});

test("one list's cursor never authorizes a page from another list", async () => {
  const { post, calls } = run([me, page(first, "?start=1", 2)]);
  const request = { channel: "criterion:sync", request: "sync", slug: "cinefan" };
  await post({ ...request, operation: "page", start: 0 });
  const result = await post({ ...request, operation: "wishPage", start: 1 });
  assert.match(result.error, /账号/);
  assert.equal(calls.length, 2);
});

test("cancel during wish import blocks writes until released, with no partial result", async () => {
  const controller = new AbortController();
  const { api, calls } = run([me, page(first), me, page(last), me]);
  const pending = api.syncAll("cinefan", p => {
    if (p.list === "wish") controller.abort();
  }, controller.signal);
  await assert.rejects(api.mark("cinefan", "123", "collect"), /正在同步/);
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(calls.length, 4);
  assert.equal(await api.currentUser(), "cinefan");
});

const subjectPath = "/subject/123/";
const interestPath = "/j/subject/123/interest";
const removePath = subjectPath + "remove";
const confirmation = JSON.stringify({ r: 0 });
const subjectPage = marked => me +
  '<meta property="og:url" content="' + origin + subjectPath + '">' +
  '<div id="interest_sect_level">' +
  (marked
    ? '<a class="collect_btn" name="pbtn-123"></a>' +
      '<form method="POST" class="miniform" action="remove"><input name="ck" value="sample"></form>'
    : ["wish", "collect"].map(value =>
      '<a class="collect_btn" name="pbtn-123-' + value + '" href="/subject/123/?interest=' + value +
      '&amp;ck=sample"></a>').join("")) +
  '</div>';

function interestForm(status = "", { comment = "", rating = "", tags = [], action = interestPath, privateMark = !!status } = {}) {
  const html = '<form method="post" action="' + action + '">' +
    ["wish", "collect"].map(value =>
      '<input type="radio" name="interest" value="' + value + '"' + (status === value ? " checked" : "") + '>',
    ).join("") +
    '<input type="checkbox" name="private"' + (privateMark ? " checked" : "") + '>' +
    '<textarea name="comment">' + comment + '</textarea>' +
    '<input name="rating" value="' + rating + '">' +
    '<input type="checkbox" name="share" value="on" checked>' +
    '</form>';
  return JSON.stringify({ html, tags, interest_status: status });
}
const posts = requests => requests.filter(r => r.method === "POST");

test("mark creates only a private wish or first viewing, then checks the returned state", async () => {
  for (const goal of ["wish", "collect"]) {
    const { api, requests } = run([
      subjectPage(false), me, interestForm(), confirmation, interestForm(goal),
    ]);
    const result = await api.mark("cinefan", "123", goal);
    assert.deepEqual(structuredClone(result), { interest: goal, changed: true });
    assert.deepEqual(requests.map(r => [r.method, r.path]), [
      ["GET", subjectPath], ["GET", "/"], ["GET", interestPath],
      ["POST", interestPath], ["GET", interestPath],
    ]);
    const [write] = posts(requests);
    assert.equal(write.redirect, "manual");
    assert.ok(write.body instanceof URLSearchParams);
    // No dates, notes, ratings, tags or pre-checked social sharing fields.
    assert.deepEqual(Object.fromEntries(write.body), {
      interest: goal, private: "on", ck: "sample",
    });
  }
});

test("state changes without confirmed privacy are flagged and never resubmitted", async () => {
  for (const goal of ["wish", "collect"]) {
    const { api, requests } = run([
      subjectPage(false), me, interestForm(), confirmation, interestForm(goal, { privateMark: false }),
    ]);
    const result = await api.mark("cinefan", "123", goal);
    assert.deepEqual(structuredClone(result), { interest: goal, changed: true, privacyUnconfirmed: true });
    assert.equal(posts(requests).length, 1);
    assert.equal(posts(requests)[0].body.get("private"), "on");
  }
});

test("marking a previously wished film watched updates it in place", async () => {
  const { api, requests } = run([
    subjectPage(true), me, interestForm("wish"), confirmation, interestForm("collect"),
  ]);
  assert.deepEqual(structuredClone(await api.mark("cinefan", "123", "collect")),
    { interest: "collect", changed: true });
  assert.equal(posts(requests).length, 1);
  assert.equal(posts(requests)[0].path, interestPath);
  assert.equal(posts(requests)[0].body.get("interest"), "collect");
});

test("unwish removes only a plain wish and verifies that it disappeared after the redirect", async () => {
  for (const response of [302, () => ({ type: "opaqueredirect", status: 0 })]) {
    const { api, requests } = run([
      subjectPage(true), me, interestForm("wish"), response, interestForm(),
    ]);
    assert.deepEqual(structuredClone(await api.mark("cinefan", "123", "unwish")),
      { interest: "unwish", changed: true });
    assert.deepEqual(requests.map(r => [r.method, r.path]), [
      ["GET", subjectPath], ["GET", "/"], ["GET", interestPath],
      ["POST", removePath], ["GET", interestPath],
    ]);
    assert.deepEqual(Object.fromEntries(posts(requests)[0].body), { ck: "sample" });
    assert.equal(posts(requests)[0].redirect, "manual");
  }
});

test("mark does not post when the requested interest is already current", async () => {
  for (const [current, goal] of [["wish", "wish"], ["collect", "collect"], ["", "unwish"]]) {
    const { api, requests } = run([subjectPage(!!current), me, interestForm(current)]);
    assert.deepEqual(structuredClone(await api.mark("cinefan", "123", goal)),
      { interest: goal, changed: false });
    assert.deepEqual(posts(requests), []);
  }
});

test("a pending mark excludes both duplicate writes and a simultaneous import", async () => {
  let release;
  const response = new Promise(resolve => { release = resolve; });
  const { api, requests } = run([() => response, me, interestForm(), confirmation, interestForm("wish")]);
  const pending = api.mark("cinefan", "123", "wish");
  await assert.rejects(api.mark("cinefan", "123", "wish"), /正在同步/);
  await assert.rejects(api.syncAll("cinefan"), /正在同步/);
  release({ url: origin + subjectPath, ok: true, status: 200, text: async () => subjectPage(false) });
  assert.equal((await pending).changed, true);
  assert.equal(posts(requests).length, 1);
});

test("mark validates the subject, operation and sender before sending any request", async () => {
  const { api, post, requests } = run();
  for (const id of ["", "-1", "0", "123/4", "../mine", "123?ck=x", "123456789012345", 123, ["123"]])
    await assert.rejects(api.mark("cinefan", id, "wish"));
  for (const goal of ["remove", "delete", "watching", "share", ""])
    await assert.rejects(api.mark("cinefan", "123", goal));
  for (const slug of [null, "", ["cinefan"], "a/b", "cinefan?x=y"])
    await assert.rejects(api.mark(slug, "123", "wish"));
  for (const sender of [{ ...source, url: origin }, { ...source, frameId: 0 }, { ...source, id: "other" }]) {
    const result = await post({ channel: "criterion:sync", operation: "mark", slug: "cinefan", id: "123", interest: "wish" }, sender);
    assert.equal(result, undefined);
  }
  assert.deepEqual(requests, []);
});

test("wrong identities, wrong subjects and unsafe form targets are never written", async () => {
  const subject = subjectPage(false);
  for (const responses of [
    [subject.replace("cinefan", "other"), me, interestForm()],
    [subject, me.replace("cinefan", "other"), interestForm()],
    [subject, '<div id="db-global-nav"><a href="/login">登录</a></div>', interestForm()],
    [subject.replace(origin + subjectPath, origin + "/subject/456/"), me, interestForm()],
    [subject.replaceAll("ck=sample", "ck="), me, interestForm()],
    [subject, me, interestForm("wish").replace('"interest_status":"wish"', '"interest_status":""')],
    [subject, me, interestForm("do")],
    [subject, me, interestForm("", { action: "/j/subject/456/interest" })],
    [subject, me, interestForm("", { action: "https://example.org" + interestPath })],
    [subject, me, "<html>登录</html>"],
    [subject, me, 403],
  ]) {
    const { api, requests } = run(responses);
    await assert.rejects(api.mark("cinefan", "123", "wish"));
    assert.deepEqual(posts(requests), []);
  }
});

test("changing an interest cannot downgrade a watched film or erase notes, tags or ratings", async () => {
  for (const [current, goal, fields] of [
    ["collect", "unwish"], ["collect", "wish"],
    ["wish", "unwish", { comment: "要保留的短评" }],
    ["wish", "unwish", { tags: ["旧标签"] }],
    ["wish", "collect", { rating: "4" }],
    ["wish", "collect", { comment: "已有短评" }],
  ]) {
    const { api, requests } = run([subjectPage(true), me, interestForm(current, fields)]);
    await assert.rejects(api.mark("cinefan", "123", goal));
    assert.deepEqual(posts(requests), []);
  }
});

test("a bad receipt, failed verification or unchanged state cannot be reported as a successful write", async () => {
  for (const [receipt, after] of [
    [JSON.stringify({ r: 1 }), interestForm()],
    [JSON.stringify({ r: 1 }), interestForm("wish")],
    [429, interestForm()], ["<html>登录</html>", interestForm()],
    [confirmation, interestForm()], [confirmation, 403],
  ]) {
    const { api, requests } = run([subjectPage(false), me, interestForm(), receipt, after]);
    await assert.rejects(api.mark("cinefan", "123", "wish"));
    assert.equal(posts(requests).length, 1);
  }
  const { api, requests } = run([subjectPage(true), me, interestForm("wish"), 302, interestForm("wish")]);
  await assert.rejects(api.mark("cinefan", "123", "unwish"));
  assert.equal(posts(requests).length, 1);
});
