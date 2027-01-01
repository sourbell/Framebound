import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { parseHTML } from "linkedom";
import { bundleScript } from "../tools/build-douban.mjs";

const script = file => readFile(new URL("../public/" + file, import.meta.url), "utf8");
const manifest = JSON.parse(await script("manifest.json"));
const [content, worker, frame, userscript] = await Promise.all([
  bundleScript("extension-content.js"), script("service-worker.js"),
  bundleScript("extension-bridge.js"), bundleScript("douban-client.js"),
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

// Three isolated extension realms or a userscript sandbox (or both).
// No browser, accounts, persisted state or external requests.
function run(responses = [], path = "/framebound", topNav = "", installations = ["extension"], embedded = false, languageApi = {}) {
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
    if (path.startsWith("https://img")) {
      assert.equal(opts.credentials, "omit");
      assert.equal(opts.redirect, "error");
      assert.equal(opts.referrerPolicy, "no-referrer");
      return responses.shift();
    }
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
  host.top = embedded ? {} : host;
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
  const context = {
    window: host, location, history, document, URL, URLSearchParams, fetch, AbortController, AbortSignal, crypto, btoa,
    setTimeout: cb => setTimeout(cb, 0), clearTimeout,
  };
  let direct;
  for (const installation of installations) {
    if (installation === "extension") {
      vm.runInNewContext(content, {
        ...context,
        chrome: { ...languageApi, runtime: { ...runtime, onMessage: listener(cb => { toTab = cb; }) } },
      });
    } else {
      const sandbox = { ...context, name: manifest.name, mount(api) {
        assert.equal(direct, undefined, "only one userscript may mount");
        direct = api;
        document.open();
        document.write('<!doctype html><html><body><div id="root"></div></body></html>');
        document.close();
      } };
      const before = Object.keys(sandbox);
      vm.runInNewContext("(() => {" + userscript + "\nFramebound.mountDouban(name, mount); })()", sandbox);
      assert.deepEqual(Object.keys(sandbox), before, "no global userscript API");
      assert.deepEqual(Object.keys(host), ["stop", "top"], "no page-visible API");
    }
  }
  if (!installations.includes("extension") || direct) {
    assert.equal(toTab, undefined);
    return { api: direct, document, calls, requests, stopped, stream, replacements };
  }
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

function both(title, check) {
  test("extension: " + title, () => check(run));
  test("userscript: " + title, () => check((responses, path, nav) => run(responses, path, nav, ["userscript"])));
}

test("extension requests small public poster files from the Douban page without credentials or changing sync", async () => {
  const image = new Response(new Uint8Array([82, 73, 70, 70]), { headers: { "content-type": "image/webp" } });
  const { api, calls } = run([image, me, page(first)]);
  const url = "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p23232422.webp";
  const [a,b] = await Promise.all([api.poster(url),api.poster(url)]);
  assert.equal(a,"data:image/webp;base64,UklGRg==");
  assert.equal(b,a);
  assert.deepEqual(calls,[url]);
  assert.equal((await api.sync("cinefan")).length,1);
});

test("poster transfer rejects external URLs, altered paths, HTML and excessive image data", async () => {
  const url = "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p23232422.webp";
  const { api, calls } = run([new Response("not a picture"), new Response(new Uint8Array(1024*1024+1), {headers:{"content-type":"image/webp"}})]);
  for(const path of [url+"?account=123",url.replace("img9.","img9.other."),url.replace("23232422","../1234"),"/mine",null,{}])
    await assert.rejects(api.poster(path));
  assert.deepEqual(calls,[]);
  await assert.rejects(api.poster(url));
  await assert.rejects(api.poster(url.replace("23232422","23232423")));
  assert.equal(calls.length,2);
});

test("the extension needs only storage and a Douban content script, without extra host grants", () => {
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.host_permissions ?? [], []);
  assert.deepEqual(manifest.optional_host_permissions ?? [], []);
  assert.deepEqual(manifest.content_scripts.flatMap(entry => entry.matches), ["https://movie.douban.com/*"]);
});

test("extension name, toolbar and standalone page share the Framebound brand", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.deepEqual(manifest.content_scripts[0].js, ["douban.js"]);
  assert.equal(manifest.name, "帧藏 · Framebound");
  assert.equal(manifest.short_name, "Framebound");
  assert.equal(manifest.action.default_title, "__MSG_openFramebound__");
  assert.equal(JSON.parse(await script("_locales/zh_CN/messages.json")).openFramebound.message, "打开" + manifest.name);
  assert.equal(parseHTML(html).document.title, manifest.name);
});

test("a userscript owns only its route and passes a private API directly to its app", () => {
  for (const route of ["/framebound", "/framebound/", "/criterion", "/criterion/"]) {
    const suffix = "?film=1317&from=a%2Fb#notes";
    const { api, document, calls, stream, replacements } = run([], route + suffix, "", ["userscript"]);
    assert.deepEqual(Object.keys(api), ["currentUser", "synopsis", "sync", "syncAll", "mark", "readReview", "writeReview"]);
    assert.equal(Object.isFrozen(api), true);
    assert.equal(document.documentElement.hasAttribute("data-framebound-userscript"), true);
    assert.deepEqual(stream, ["open", "write", "close"]);
    assert.deepEqual(replacements, route.startsWith("/criterion") ? [origin + "/framebound" + suffix] : []);
    assert.deepEqual(calls, []);
  }
  for (const route of ["/", "/framebound/extra", "/criterion2", "/subject/123/"]) {
    const { document, calls, stream } = run([], route, "", ["userscript", "extension"]);
    assert.equal(document.querySelectorAll("[data-afterimage-nav]").length, 1);
    assert.deepEqual(calls, []);
    assert.deepEqual(stream, []);
  }
});

test("neither installation claims embedded or off-origin documents", () => {
  for (const installation of ["userscript", "extension"]) {
    for (const [url, embedded] of [["/framebound", true], ["https://example.org/framebound", false]]) {
      const { document, calls, stream } = run([], url, "", [installation], embedded);
      assert.equal(document.querySelector("[data-afterimage-nav], iframe, #root"), null);
      assert.deepEqual(stream, []);
      assert.deepEqual(calls, []);
    }
  }
});

test("the first installed archive keeps its document in either execution order", () => {
  for (const order of [["userscript", "extension"], ["extension", "userscript"], ["userscript", "userscript"]]) {
    const { document, calls, stream } = run([], "/framebound", "", order);
    assert.deepEqual(stream, ["open", "write", "close"]);
    assert.equal(document.querySelectorAll("#root, iframe").length, 1);
    assert.equal(!!document.querySelector("iframe"), order[0] === "extension");
    assert.deepEqual(calls, []);
  }
  const legacy = '<iframe title="' + manifest.name + '" src="' + base + 'index.html"></iframe>';
  const existing = run([], "/framebound", legacy, ["userscript"]);
  assert.equal(existing.api, undefined);
  assert.deepEqual(existing.stream, []);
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

both("global navigation adds a single independent shortcut immediately after 豆品", (run) => {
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

const details = '<div id="content"><div class="article"><div class="subject">' +
  '<div id="info">电影资料</div><div id="rating-trend"></div></div></div></div>';

test("a language change updates Douban inserts without changing links or reading personal data", async () => {
  const key = "framebound.ui.language";
  const listeners = [];
  const api = {
    i18n: { getUILanguage: () => "zh-HK" },
    storage: {
      local: {get: async k => { assert.equal(k, key); return {[k]:"en"}; }},
      onChanged: { addListener: fn => listeners.push(fn) },
    },
  };
  const home = run([], "/framebound", "", ["extension"], false, api);
  const subject = run([], "/subject/1291557/", details, ["extension"], false, api);
  const nav = subject.document.querySelector("[data-afterimage-nav]");
  const imprint = subject.document.querySelector("[data-framebound-imprint]");
  const links = [...imprint.querySelectorAll("a")];
  assert.equal(nav.textContent, "幀藏 · Framebound");
  assert.equal(home.document.documentElement.lang, "zh-TW");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(home.document.title, "Framebound");
  assert.equal(nav.textContent, "Framebound");
  assert.equal(links[0].textContent, "My history ↗");
  assert.match(links[3].title, /Directors.*tied #9/);
  const before = links.map(link => link.href);
  listeners.forEach(fn => fn({[key]:{newValue:"zh-CN"}}, "local"));
  assert.equal(home.document.title, manifest.name);
  assert.equal(home.document.querySelector("iframe").title, manifest.name);
  assert.equal(nav.textContent, manifest.name);
  assert.match(links[3].title, /导演榜 并列 #9/);
  listeners.forEach(fn => fn({[key]:{newValue:"auto"}}, "local"));
  assert.equal(links[0].textContent, "我的紀錄 ↗");
  assert.equal(subject.document.querySelector("#info").textContent, "电影资料");
  assert.deepEqual([...imprint.querySelectorAll("a")].map(a=>a.href), before);
  assert.deepEqual([...home.calls,...subject.calls], []);
});

both("subject imprints link exact public ranks and the diary without reading any account", run => {
  const { document, calls, stream } = run([], "/subject/1291557/?from=search", details);
  const imprint = document.querySelector("[data-framebound-imprint]");
  assert.equal(imprint.previousElementSibling.id, "info");
  assert.equal(imprint.nextElementSibling.id, "rating-trend");
  const links = [...imprint.querySelectorAll("a")];
  assert.deepEqual(links.map(a => a.href), [
    "diary", "criterion", "bfi-2022-critics", "bfi-2022-directors", "tspdt-1000", "letterboxd-2026",
  ].map(source => origin + "/framebound#subject/1291557/" + source));
  assert.ok(links.every(a => a.target === "_blank" && a.rel.includes("noopener")));
  assert.deepEqual(links.slice(1).map(a => a.querySelector("b").firstChild.textContent),
    ["#147", "#5", "#9", "#17", "#92"]);
  assert.match(links[5].title, /Letterboxd Top 500.*#92/);
  assert.match(links[3].title, /BFI 2022 导演榜 并列 #9/);
  assert.deepEqual(calls, []);
  assert.deepEqual(stream, []);
});

test("imprints are unique, scoped to matched titles and don't give a box spine to a member", () => {
  const member = run([], "/subject/1307914", details, ["extension", "userscript"]);
  const imprints = member.document.querySelectorAll("[data-framebound-imprint]");
  assert.equal(imprints.length, 1);
  assert.match(imprints[0].querySelector("nav").textContent, /CC 套装#1159/);
  assert.equal(imprints[0].querySelectorAll("a").length, 2);
  for (const path of ["/subject/9999999999/", "/subject/1291557/comments", "/subject/1291557/photos/", "/"]) {
    assert.equal(run([], path, details).document.querySelector("[data-framebound-imprint]"), null);
  }
});

test("the host passes only a validated public subject fragment to the packaged frame", () => {
  for (const hash of ["#subject/1291557/diary", "#subject/1307914/criterion", "#subject/1291557/bfi-2022-directors"]) {
    const { document } = run([], "/framebound?foo=bar" + hash);
    assert.equal(document.querySelector("iframe").src, base + "index.html" + hash);
  }
  for (const hash of ["#subject/1291557/mark", "#subject/0/diary", "#subject/1291557/diary?auto=1", "#subject/12/diary/extra"])
    assert.equal(run([], "/framebound" + hash).document.querySelector("iframe").src, base + "index.html");
});

test("bridge is absent on localhost, and only the packaged frame can request records", async () => {
  const window = {};
  vm.runInNewContext(frame, { window, location: { protocol: "http:" } });
  assert.equal(window.criterionBridge, undefined);
  const { post, calls } = run();
  for (const override of [{ url: origin + "/" }, { frameId: 0 }, { id: "unknown" },
    { url: base + "other.html#subject/1291557/diary" }, { url: base + "index.html?other#subject/1291557/diary" }]) {
    assert.equal(await post({ channel: "criterion:sync", operation: "identity" }, { ...source, ...override }), undefined);
  }
  assert.deepEqual(calls, []);
});

const summary = '<div id="link-report-intra" class="indent">' +
  '<span property="v:summary">\n　　第一段 &amp; 两位主角。 <br/>　　第二段。' +
  '<script>unsafe()</script><a class="copyright">©豆瓣</a></span></div>';

test("the packaged frame on a subject link can still load the film synopsis", async () => {
  const { post, calls } = run([me + summary]);
  const reply = await post({ channel: "criterion:sync", operation: "synopsis", id: "1291557" },
    { ...source, url: source.url + "#subject/1291557/criterion" });
  assert.equal(reply.value, "第一段 & 两位主角。\n第二段。");
  assert.deepEqual(calls, ["/subject/1291557/"]);
});

both("synopsis requests only a numeric subject id and returns just the complete plain text", async (run) => {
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

both("synopsis distinguishes empty entries from verification, wrong films, and transient failures", async (run) => {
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

both("two pages return only title, aliases, date, year, numeric subject id and progress", async (run) => {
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

both("sync keeps only public Douban poster identifiers from the item's picture", async (run) => {
  const pic = (html, url) => html.replace('<li class="title">', '<div class="pic"><img src="' + url + '"></div><li class="title">');
  const valid = pic(first, "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2873896406.webp?ignored=123");
  const other = pic(last, "https://example.org/view/photo/s_ratio_poster/public/p2873896406.webp");
  const { api, calls } = run([me, page(valid + other)]);
  const rows = await api.sync("cinefan");
  assert.equal(rows[0].poster, "9/2873896406");
  assert.equal(rows[1].poster, undefined);
  assert.equal(calls.length, 2);
});

const withComment = (item, html) =>
  item.replace("</div>", '<span class="comment">' + html + "</span></div>");
const journal = "【帧藏·观影札记】\n2026-06-28｜重看｜声音：楼梯间的高跟鞋声\n2026-06-25｜初看｜一句话：这场雨好长。\n【/帧藏】";

both("watched journals separate first notes and rewatches, preserving date-only entries without importing full reviews", async (run) => {
  const comment = "豆瓣原短评<br>" + journal.replaceAll("\n", "<br>") + "<br>短评末尾";
  const firstOnly = "【帧藏·观影札记】\r\n2024-02-29｜初看\r\n【/帧藏】";
  const watched = withComment(first, comment) + withComment(last, firstOnly);
  const wished = withComment(film(789, "花火", "2026-07-01"), comment);
  const { api, calls } = run([me, page(watched), me, page(wished)]);
  assert.deepEqual(structuredClone(await api.syncAll("cinefan")), {
    watched: [
      {
        id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000,
        firstNote: { date: "2026-06-25", type: "一句话", note: "这场雨好长。" },
        rewatches: [{ date: "2026-06-28", type: "声音", note: "楼梯间的高跟鞋声" }],
      },
      { id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000, firstNote: { date: "2024-02-29" } },
    ],
    wishes: [{ id: "789", title: "花火", aliases: [], date: "2026-07-01", year: 2000 }],
  });
  assert.equal(calls.length, 4);
});

both("a truncated journal cannot leak partial notes or suppress another film's date-only rewatch", async (run) => {
  const broken = withComment(first, journal.replace("【/帧藏】", ""));
  const rewatchOnly = withComment(last, "【帧藏·观影札记】\n2026-06-30｜重看\n【/帧藏】");
  const { api } = run([me, page(broken + rewatchOnly)]);
  assert.deepEqual(structuredClone(await api.sync("cinefan")), [
    { id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000, rewatchInvalid: true },
    { id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000, rewatches: [{ date: "2026-06-30" }] },
  ]);
});

both("sync restores only rewatch rows from the watched grid, never wish notes or full reviews", async (run) => {
  const comment = "原短评<br>【帧藏·重看】<br />\r\n" +
    "2026-06-30｜声音：&lt;雨&gt; &amp; <em>风</em> &amp;lt;br&amp;gt;\r\n" +
    "2026-06-29<br>【/帧藏】<br>保留在豆瓣的文字";
  const { api, calls } = run([me, page(withComment(first, comment)), me, page(withComment(last, comment))]);
  assert.deepEqual(structuredClone(await api.syncAll("cinefan")), {
    watched: [{
      id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000,
      rewatches: [
        { date: "2026-06-30", type: "声音", note: "<雨> & 风 &lt;br&gt;" },
        { date: "2026-06-29" },
      ],
    }],
    wishes: [{ id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000 }],
  });
  assert.deepEqual(calls, [
    "/", "/people/cinefan/collect?start=0&sort=time&mode=grid",
    "/", "/people/cinefan/wish?start=0&sort=time&mode=grid",
  ]);
});

both("broken rewatch blocks flag just that film, ordinary comments and other nodes stay private", async (run) => {
  const broken = withComment(first, "【帧藏·重看】\n2026-09-30\n残缺的区块");
  const ordinary = withComment(last, "喜欢这个结尾。").replace("</div>", "<span>【帧藏·重看】\n2026-01-01\n【/帧藏】</span></div>");
  const { api, calls } = run([me, page(broken + ordinary)]);
  assert.deepEqual(structuredClone(await api.sync("cinefan")), [
    { id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000, rewatchInvalid: true },
    { id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000 },
  ]);
  assert.equal(calls.length, 2);
});

both("a 200 response that stays on /mine identifies the owner and rechecks it before syncing", async (run) => {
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

both("conflicting profiles, off-site links and friends' lists cannot authorize synchronization", async (run) => {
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

both("a missing date stays unknown without dropping the film or truncating later pages", async (run) => {
  const undated = first.replace('<span class="date">2026-06-28</span>', "");
  const { api, calls } = run([me, page(undated, "?start=1", 2), page(last, "", 2)]);
  const progress = [];
  const result = await api.sync("cinefan", p => progress.push(p.count));
  assert.deepEqual(Array.from(result, f => [f.id, f.date]), [["123", ""], ["456", "2024-02-29"]]);
  assert.deepEqual(progress, [1, 2]);
  assert.equal(calls.at(-1), "/people/cinefan/collect?start=1&sort=time&mode=grid");
});

both("logged out, empty account, and changed identity have distinct outcomes", async (run) => {
  assert.equal(await run(['<nav id="db-global-nav"><a href="/login">登录</a></nav>']).api.currentUser(), null);
  assert.equal((await run([me, page("<h1>我看过的电影(0)</h1>")]).api.sync("cinefan")).length, 0);
  const { api, calls } = run([me]);
  await assert.rejects(api.sync("other"), /豆瓣账号/);
  assert.deepEqual(calls, ["/"]);
});

both("rate limits, malformed pages, repeated records and untrusted pagination fail closed", async (run) => {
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

both("abort cancels in-flight reading and never returns a partial list", async (run) => {
  const controller = new AbortController();
  const { api, calls } = run([me, signal => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    controller.abort();
  })]);
  await assert.rejects(api.sync("cinefan", undefined, controller.signal), { name: "AbortError" });
  assert.equal(calls.length, 2);
});

both("syncAll checks the same owner and paginates watched and wished separately", async (run) => {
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

both("empty lists need an explicit zero count and don't masquerade as a missing page", async (run) => {
  const empty = page("<h1>我想看的电影 (0)</h1>");
  const { api } = run([me, page(first), me, empty]);
  const result = await api.syncAll("cinefan");
  assert.equal(result.watched.length, 1);
  assert.equal(result.wishes.length, 0);
  await assert.rejects(run([me, page(first), me, page("")]).api.syncAll("cinefan"), /想看/);
});

both("a failed wish list or changed owner rejects the entire import", async (run) => {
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

both("cancel during wish import blocks writes until released, with no partial result", async (run) => {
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

const block = "【帧藏·重看】\n2026-06-28｜声音：楼梯间的高跟鞋声\n【/帧藏】";
const original = "这段音乐。\n记得那场雨。";
const appended = original + "\n\n" + block;
const snapshot = { comment: original, privateMark: true, limit: 350 };
function reviewForm({ comment = original, privateMark = true, rating = "4",
  tags = ["电影节", "修复版"], tagText = "", limit = 350, status = "collect" } = {}) {
  const form = JSON.parse(interestForm(status, { privateMark, comment, rating, tags }));
  form.html = form.html
    .replace('<textarea name="comment">', '<textarea name="comment" maxlength="' + limit + '">')
    .replace('<input name="rating"', '<input type="hidden" name="rating"')
    .replace("</form>", '<input type="text" name="tags" value="' + tagText + '">' +
      '<input type="hidden" name="foldcollect" value="F">' +
      '<input type="checkbox" name="share-shuo" value="douban" checked>' +
      '<input type="checkbox" name="share-sina" value="sina" checked></form>');
  return JSON.stringify(form);
}

both("review preview is read-only and exports no credentials, tags, rating or other form fields", async (run) => {
  const { api, requests } = run([subjectPage(true), me, reviewForm()]);
  assert.deepEqual(structuredClone(await api.readReview("cinefan", "123")), snapshot);
  assert.deepEqual(requests.map(r => r.path), [subjectPath, "/", interestPath]);
  assert.deepEqual(posts(requests), []);
});

both("a blank short review keeps its empty rating, empty tags and server character budget", async (run) => {
  const empty = { comment: "", rating: "", tags: [], limit: 400 };
  const { api, requests } = run([
    subjectPage(true), me, reviewForm(empty),
    subjectPage(true), me, reviewForm(empty), confirmation, reviewForm({ ...empty, comment: block }),
  ]);
  const previous = await api.readReview("cinefan", "123");
  assert.deepEqual(structuredClone(previous), { ...snapshot, comment: "" });
  assert.equal((await api.writeReview("cinefan", "123", previous, block)).changed, true);
  assert.deepEqual(Object.fromEntries(posts(requests)[0].body), {
    ck: "sample", interest: "collect", rating: "", tags: "", foldcollect: "F",
    comment: block, private: "on",
  });
});

both("pending review writes exclude simultaneous reads, syncs and other marks", async (run) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const { api, requests } = run([
    () => pending, me, reviewForm(), confirmation, reviewForm({ comment: appended }),
  ]);
  const first = api.writeReview("cinefan", "123", snapshot, appended);
  await assert.rejects(api.readReview("cinefan", "123"), /正在同步/);
  await assert.rejects(api.writeReview("cinefan", "123", snapshot, appended), /正在同步/);
  await assert.rejects(api.mark("cinefan", "123", "wish"), /正在同步/);
  await assert.rejects(api.syncAll("cinefan"), /正在同步/);
  release({ url: origin + subjectPath, ok: true, status: 200, text: async () => subjectPage(true) });
  assert.equal((await first).changed, true);
  assert.equal(posts(requests).length, 1);
});

both("review preserves the existing private or confirmed public mark and never shares", async (run) => {
  for (const privateMark of [true, false]) {
    const { api, requests } = run([
      subjectPage(true), me, reviewForm({ privateMark }),
      confirmation, reviewForm({ privateMark, comment: appended }),
    ]);
    const result = await api.writeReview("cinefan", "123", { ...snapshot, privateMark }, appended, !privateMark);
    assert.deepEqual(structuredClone(result), { privateMark, changed: true });
    assert.equal(posts(requests).length, 1);
    assert.deepEqual(Object.fromEntries(posts(requests)[0].body), {
      ck: "sample", interest: "collect", rating: "4", tags: "电影节 修复版",
      foldcollect: "F", comment: appended, ...(privateMark && { private: "on" }),
    });
    assert.deepEqual(requests.map(r => r.path), [subjectPath, "/", interestPath, interestPath, interestPath]);
  }
});

both("review validates confirmation, content, character budget and duplicate text before writing", async (run) => {
  const { api, requests } = run();
  const write = (expected, comment, confirm) => api.writeReview("cinefan", "123", expected, comment, confirm);
  for (const confirm of [false, undefined, "true", 1])
    await assert.rejects(write({ ...snapshot, privateMark: false }, appended, confirm), /公开/);
  for (const text of [null, "", block, original + "\n\n" + "字".repeat(350)])
    await assert.rejects(write(snapshot, text));
  await assert.rejects(write({ ...snapshot, limit: 20 }, appended));
  assert.equal((await write({ ...snapshot, comment: appended }, appended)).changed, false);
  assert.deepEqual(requests, []);
});

both("legacy migration and journal edits preserve surrounding prose, privacy, rating and tags without sharing", async (run) => {
  const wrap = text => original + "\n\n" + text + "\n后加的豆瓣短评。";
  const edited = journal.replace("高跟鞋声", "脚步声").replace("这场雨好长。", "那天也是雨天。");
  for (const [prior, next, privateMark] of [[block, journal, true], [journal, edited, false]]) {
    const expected = { ...snapshot, privateMark, comment: wrap(prior) };
    const comment = wrap(next);
    const { api, requests } = run([
      subjectPage(true), me, reviewForm(expected), confirmation, reviewForm({ privateMark, comment }),
    ]);
    if (!privateMark) {
      await assert.rejects(api.writeReview("cinefan", "123", expected, comment, "true"), /公开/);
      assert.deepEqual(requests, []);
    }
    const result = await api.writeReview("cinefan", "123", expected, comment, !privateMark);
    assert.deepEqual(structuredClone(result), { privateMark, changed: true });
    assert.equal(posts(requests).length, 1);
    assert.deepEqual(Object.fromEntries(posts(requests)[0].body), {
      ck: "sample", interest: "collect", rating: "4", tags: "电影节 修复版",
      foldcollect: "F", comment, ...(privateMark && { private: "on" }),
    });
  }
});

both("split lists stop on the wrong category, missing subjects, duplicates or a broken next link", async(run)=>{
  const all=typedPage("collect","all",first,2,"?start=1",2);
  const movie=typedPage("collect","movie",first,1);
  const television=typedPage("collect","tv",last,1);
  for(const [responses,error] of [
    [[all,television],/类型/],
    [[all,movie,typedPage("collect","tv","",0)],/分类/],
    [[all,movie,typedPage("collect","tv",first,1)],/同步期间/],
    [[all,typedPage("collect","movie",last,1),typedPage("collect","tv",film(333,"其他","2026-01-03"),1)],/分类/],
    [[all,typedPage("collect","movie",first,2,"?start=1&type=tv",2)],/识别|分页/],
    [[all,movie,429],/限制/],
  ]) await assert.rejects(run([me,...responses]).api.sync("cinefan"),error);
});

const typedPage = (list,kind,html,count,next="",pages=1) => {
  const options = {all:"全部",movie:"电影",tv:"电视"};
  const tabs = '<div class="tabs-more"><span class="gray">影片类型:</span><a class="lnk-tab-more" href="#"><span>' +
    options[kind] + '</span></a><ul class="tabs-more-list">' + Object.entries(options)
      .filter(([value])=>value!==kind).map(([value,name])=>'<li><a href="/people/cinefan/'+list+'?sort=time&mode=grid&start=0&type='+value+'&filter=all">'+name+'</a></li>').join("")+
    '</ul></div>';
  return '<h1>我的收藏 ('+count+')</h1>'+tabs+page(html,next,pages);
};

both("typed collections use Douban movie and TV pages without subject lookups, validating the all-items count",async(run)=>{
  const season = film(883,"星河","2026-05-04");
  const {api,calls}=run([
    me, typedPage("collect","all",first+season,3,"?start=2",2),
    typedPage("collect","movie",first,2,"?start=1&type=movie",2),
    typedPage("collect","movie",last,2,"",2),
    typedPage("collect","tv",season,1),
    me, typedPage("wish","all",film(999,"未知剧名","2026-06-03"),1),
    typedPage("wish","movie","",0),typedPage("wish","tv",film(999,"未知剧名","2026-06-03"),1),
  ]);
  const {watched,wishes}=await api.syncAll("cinefan");
  assert.deepEqual(Array.from(watched,r=>[r.id,r.medium]), [["123","film"],["883","series"],["456","film"]]);
  assert.deepEqual(Array.from(wishes,r=>[r.id,r.medium]), [["999","series"]]);
  assert.deepEqual(calls.filter(c=>c.includes("type=")).map(c=>new URL(c,origin).searchParams.get("type")),["movie","movie","tv","movie","tv"]);
  assert.ok(!calls.some(c=>c.includes("/subject/")));
});

both("archive reads only an explicit medium and personal stars from each collection item", async (run) => {
  const tv = first.replace('class="item"', 'class="item" data-type="tv"')
    .replace('<span class="date">', '<span class="rating4-t extra"></span><span class="date">');
  const movie = last.replace('class="item"', 'class="item" data-type="movie"')
    .replace('<span class="date">', '<div class="rating_nums">9.7</div><span class="date">');
  const other = film(321, "其他条目", "2022-02-02")
    .replace('</div>', '<span class="rating6-t"></span><span class="comment">rating5-t</span></div>');
  const { api, calls } = run([me, page(tv + movie + other)]);
  const rows = await api.sync("cinefan");
  assert.deepEqual(Array.from(rows, (r) => [r.medium, r.myRating]),
    [["series",4], ["film",undefined], [undefined,undefined]]);
  assert.equal(calls.length, 2);
});

both("journal changes cannot remove a viewing, move its date, change its role or rewrite ordinary text", async (run) => {
  const { api, requests } = run();
  const comment = original + "\n\n" + journal + "\n保留结尾。";
  for (const next of [
    comment.replace("2026-06-28｜重看｜声音：楼梯间的高跟鞋声\n", ""),
    comment.replace("2026-06-28", "2026-06-29"),
    comment.replace("初看", "重看"),
    comment.replace(original, "删除原短评"),
    comment.replace("保留结尾。", ""),
  ]) {
    await assert.rejects(api.writeReview("cinefan", "123", { ...snapshot, comment }, next, true), /观影札记/);
  }
  assert.deepEqual(requests, []);
});

both("review never changes the account, watched status, stale preview or ambiguous form", async (run) => {
  for (const responses of [
    [subjectPage(true), me.replace("cinefan", "other")],
    [subjectPage(false), me, reviewForm()],
    [subjectPage(true), me, reviewForm({ status: "wish" })],
    [subjectPage(true), me, reviewForm({ privateMark: false })],
    [subjectPage(true), me, reviewForm({ comment: "另一个页面已改过" })],
    [subjectPage(true), me, reviewForm({ limit: 40 })],
    [subjectPage(true), me, reviewForm({ tagText: "不一致" })],
    [subjectPage(true), me, reviewForm().replace("foldcollect", "unexpected")],
  ]) {
    const { api, requests } = run(responses);
    await assert.rejects(api.writeReview("cinefan", "123", snapshot, appended, true));
    assert.deepEqual(posts(requests), []);
  }
});

both("review never repeats a failed write or claims success on a changed readback", async (run) => {
  for (const [receipt, after] of [
    [429], [JSON.stringify({ r: 1 })], [confirmation, 403], [confirmation, reviewForm()],
    [confirmation, reviewForm({ comment: appended, privateMark: false })],
    [confirmation, reviewForm({ comment: appended, rating: "3" })],
    [confirmation, reviewForm({ comment: appended, tags: [] })],
  ]) {
    const { api, requests } = run([subjectPage(true), me, reviewForm(), receipt, after]);
    await assert.rejects(api.writeReview("cinefan", "123", snapshot, appended), /请先到豆瓣核对/);
    assert.equal(posts(requests).length, 1);
  }
});

both("mark creates only a private wish or first viewing, then checks the returned state", async (run) => {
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

both("state changes without confirmed privacy are flagged and never resubmitted", async (run) => {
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

both("marking a previously wished film watched updates it in place", async (run) => {
  const { api, requests } = run([
    subjectPage(true), me, interestForm("wish"), confirmation, interestForm("collect"),
  ]);
  assert.deepEqual(structuredClone(await api.mark("cinefan", "123", "collect")),
    { interest: "collect", changed: true });
  assert.equal(posts(requests).length, 1);
  assert.equal(posts(requests)[0].path, interestPath);
  assert.equal(posts(requests)[0].body.get("interest"), "collect");
});

both("unwish removes only a plain wish and verifies that it disappeared after the redirect", async (run) => {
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

both("mark does not post when the requested interest is already current", async (run) => {
  for (const [current, goal] of [["wish", "wish"], ["collect", "collect"], ["", "unwish"]]) {
    const { api, requests } = run([subjectPage(!!current), me, interestForm(current)]);
    assert.deepEqual(structuredClone(await api.mark("cinefan", "123", goal)),
      { interest: goal, changed: false });
    assert.deepEqual(posts(requests), []);
  }
});

both("a pending mark excludes both duplicate writes and a simultaneous import", async (run) => {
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

both("mark validates the subject and operation before sending any request", async (run) => {
  const { api, requests } = run();
  for (const id of ["", "-1", "0", "123/4", "../mine", "123?ck=x", "123456789012345", 123, ["123"]])
    await assert.rejects(api.mark("cinefan", id, "wish"));
  for (const goal of ["remove", "delete", "watching", "share", ""])
    await assert.rejects(api.mark("cinefan", "123", goal));
  for (const slug of [null, "", ["cinefan"], "a/b", "cinefan?x=y"])
    await assert.rejects(api.mark(slug, "123", "wish"));
  assert.deepEqual(requests, []);
});

test("extension mark validates the sender before sending any request", async () => {
  const { post, requests } = run();
  for (const sender of [{ ...source, url: origin }, { ...source, frameId: 0 }, { ...source, id: "other" }]) {
    const result = await post({ channel: "criterion:sync", operation: "mark", slug: "cinefan", id: "123", interest: "wish" }, sender);
    assert.equal(result, undefined);
  }
  assert.deepEqual(requests, []);
});

both("wrong identities, wrong subjects and unsafe form targets are never written", async (run) => {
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

both("changing an interest cannot downgrade a watched film or erase notes, tags or ratings", async (run) => {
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

both("a bad receipt, failed verification or unchanged state cannot be reported as a successful write", async (run) => {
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

both("plain journal lines restore dates and untyped notes without the surrounding Douban prose", async (run) => {
  const comment = "开头的长镜头令人难忘。<br><br>2026.12.29 重看 · 电影的结尾<br />\r\n" +
    "2026.12.27 初看\r\n\r\n补记：音乐也值得再听。";
  const other = "原短评。\r\n\r\n2026.12.28 重看\r\n2024.02.29 初看 · 喜欢雨声。<br><br>后来写的字。";
  const { api, calls } = run([me, page(withComment(first, comment) + withComment(last, other))]);
  assert.deepEqual(structuredClone(await api.sync("cinefan")), [
    {
      id: "123", title: "花样年华", aliases: ["花樣年華", "In the Mood for Love"], date: "2026-06-28", year: 2000,
      firstNote: { date: "2026-12-27" },
      rewatches: [{ date: "2026-12-29", note: "电影的结尾" }],
    },
    {
      id: "456", title: "一一", aliases: [], date: "2024-02-29", year: 2000,
      firstNote: { date: "2024-02-29", note: "喜欢雨声。" },
      rewatches: [{ date: "2026-12-28" }],
    },
  ]);
  assert.deepEqual(calls, ["/", "/people/cinefan/collect?start=0&sort=time&mode=grid"]);
});

both("migrating and editing plain journal lines keeps both ends of a review and never shares", async (run) => {
  const wrap = text => original + "\n\n" + text + "\n\n补记：别忘了片尾曲。";
  const plain = "2026.06.28 重看 · 楼梯间的高跟鞋声\n2026.06.25 初看 · 这场雨好长。";
  for (const [prior, next, privateMark] of [
    [journal, plain, true],
    [plain, plain.replace("楼梯间的高跟鞋声", "电影的结尾"), false],
  ]) {
    const expected = { ...snapshot, privateMark, comment: wrap(prior) };
    const comment = wrap(next);
    const { api, requests } = run([
      subjectPage(true), me, reviewForm(expected), confirmation, reviewForm({ privateMark, comment }),
    ]);
    if (!privateMark)
      await assert.rejects(api.writeReview("cinefan", "123", expected, comment, false), /公开/);
    const result = await api.writeReview("cinefan", "123", expected, comment, !privateMark);
    assert.deepEqual(structuredClone(result), { privateMark, changed: true });
    assert.equal(posts(requests).length, 1);
    assert.deepEqual(Object.fromEntries(posts(requests)[0].body), {
      ck: "sample", interest: "collect", rating: "4", tags: "电影节 修复版",
      foldcollect: "F", comment, ...(privateMark && { private: "on" }),
    });
  }
});
