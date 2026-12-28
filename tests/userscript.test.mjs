import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { parseHTML } from "linkedom";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [source, meta, manifest] = await Promise.all([
  read("dist/userscript/Framebound.user.js"),
  read("dist/userscript/Framebound.meta.js"),
  read("public/manifest.json").then(JSON.parse),
]);
const script = new vm.Script(source, { filename: "Framebound.user.js" });
const origin = "https://movie.douban.com";
const personal = "afterimage.v1.personal";
const waitFor = (t, check) => t.waitFor(check, { timeout: 5000 });

test("the installable script and update metadata describe the same scoped release", () => {
  assert.ok(source.startsWith(meta.trimEnd()));
  assert.match(
    meta.trimEnd(),
    /^\/\/ ==UserScript==\n[\s\S]*\n\/\/ ==\/UserScript==$/,
  );
  const values = (field) =>
    [...meta.matchAll(new RegExp("^//\\s+@" + field + "\\s+(.+)$", "gm"))].map(
      (match) => match[1].trim(),
    );
  assert.deepEqual(values("version"), [manifest.version]);
  assert.deepEqual(values("match"), [origin + "/*"]);
  assert.deepEqual(values("run-at"), ["document-start"]);
  assert.deepEqual(values("sandbox"), ["DOM"]);
  assert.deepEqual(values("grant").sort(), [
    "GM_addValueChangeListener",
    "GM_getValue",
    "GM_removeValueChangeListener",
    "GM_setValue",
  ]);
  assert.match(meta, /@noframes\b/);
  assert.doesNotMatch(meta, /@(include|require|resource|connect)\b/);
  for (const [field, suffix] of [
    ["updateURL", "meta"],
    ["downloadURL", "user"],
  ]) {
    assert.deepEqual(values(field), [
      "https://raw.githubusercontent.com/sourbell/Framebound/main/userscript/Framebound." +
        suffix +
        ".js",
    ]);
  }
});

// Execute the built file, not its source modules. Each tab has a separate
// userscript sandbox and DOM; only the script manager's values are shared.
function tab(
  t,
  path,
  { values = new Map(), child = false, extra = "", reply } = {},
) {
  const { document, window } = parseHTML(
    '<html><head></head><body><nav id="db-global-nav"><div class="global-nav-items">' +
      "<ul><li><a>豆品</a></li><li><a>其他</a></li></ul></div></nav>" +
      extra +
      "</body></html>",
  );
  document.fonts = { ready: Promise.resolve() };
  window.HTMLElement.prototype.hidePopover ??= () => {};
  window.HTMLElement.prototype.showModal ??= () => {};
  window.HTMLElement.prototype.close ??= () => {};
  document.readyState = "loading";
  document.open = () => document.replaceChildren();
  document.write = (html) => {
    const root = parseHTML(html).document.documentElement;
    document.replaceChildren(document.importNode(root, true));
  };
  document.close = () => {
    document.readyState = "complete";
  };
  const location = new URL(path, origin);
  const requests = [],
    pageStorage = [],
    listeners = new Map(),
    timers = new Set();
  t.after(() => timers.forEach(clearTimeout));
  const sandbox = {
    document,
    location,
    URL,
    URLSearchParams,
    crypto,
    AbortController,
    AbortSignal,
    reportError: (error) => assert.fail(error),
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLIFrameElement: window.HTMLIFrameElement,
    addEventListener: window.addEventListener,
    removeEventListener: window.removeEventListener,
    history: {
      replaceState(_, __, url) {
        location.href = new URL(url, location).href;
      },
    },
    setTimeout(fn, ms, ...args) {
      // Skip the polite delay between two simulated list requests.
      const timer = setTimeout(fn, ms === 1800 ? 0 : ms, ...args);
      timers.add(timer);
      return timer;
    },
    clearTimeout,
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ fontSize: "36px" }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    get localStorage() {
      pageStorage.push("local");
    },
    get sessionStorage() {
      pageStorage.push("session");
    },
    async fetch(url, options) {
      requests.push([url, options?.method || "GET"]);
      if (reply)
        return {
          url: new URL(url, origin).href,
          status: 200,
          ok: true,
          text: async () => reply(url),
        };
      throw new Error("No network in userscript tests");
    },
    GM_getValue: (key, fallback) =>
      values.has(key) ? values.get(key) : fallback,
    GM_setValue: (key, value) => values.set(key, value),
    GM_addValueChangeListener(key, callback) {
      listeners.set(key, callback);
      return key;
    },
    GM_removeValueChangeListener: (key) => listeners.delete(key),
  };
  sandbox.window = sandbox.self = sandbox;
  sandbox.top = child ? {} : sandbox;
  const context = vm.createContext(sandbox);
  const run = () => {
    script.runInContext(context);
    document.dispatchEvent(new window.Event("DOMContentLoaded"));
    assert.equal(context.criterionBridge, undefined);
    assert.equal(context.frameboundClient, undefined);
    assert.equal(context.mark, undefined);
  };
  run();
  return { document, location, run, requests, pageStorage, listeners };
}

test("a normal movie page only gets one link after 豆品, never the application", (t) => {
  const page = tab(t, "/subject/1292434/");
  page.run();
  const links = page.document.querySelectorAll("nav a");
  assert.equal(links.length, 3);
  assert.equal(links[1].href, origin + "/framebound");
  assert.equal(links[1].textContent, manifest.name);
  assert.equal(page.document.querySelector("style, #root, iframe"), null);
  assert.deepEqual(page.requests, []);
  assert.deepEqual(page.pageStorage, []);
});

test("foreign origins, subframes and an existing extension frame are left alone", (t) => {
  for (const page of [
    tab(t, "https://example.org/framebound"),
    tab(t, "/framebound", { child: true }),
    tab(t, "/framebound", {
      extra: "<iframe data-framebound-extension></iframe>",
    }),
  ]) {
    assert.ok(page.document.querySelector("#db-global-nav"));
    assert.equal(
      page.document.querySelector("[data-afterimage-nav], #root"),
      null,
    );
    assert.deepEqual(page.requests, []);
  }
});

test("the bundled personal library renders, persists a wish and follows another tab", async (t) => {
  const values = new Map();
  const first = tab(t, "/criterion/?from=bookmark#film", { values });
  assert.equal(first.location.href, origin + "/framebound?from=bookmark#film");
  const { document } = first;
  await waitFor(t, () => assert.ok(document.querySelector(".wish")));
  assert.ok(
    document.documentElement.hasAttribute("data-framebound-userscript"),
  );
  assert.equal(document.title, manifest.name);
  assert.equal(
    document.querySelector("script, iframe, link[rel=stylesheet]"),
    null,
  );
  assert.ok(document.querySelector("style")?.textContent.includes(".atlas"));
  assert.equal(document.querySelector(".coverage strong").textContent, "0");
  assert.equal(
    document.querySelector(".coverage .source").textContent,
    "同步豆瓣",
  );
  assert.match(document.querySelector("#root").textContent, /花样年华/);
  assert.doesNotMatch(document.body.textContent, /示例数据|楼梯间的高跟鞋声/);

  document.querySelector(".wish").click();
  await waitFor(t, () =>
    assert.equal(document.querySelector(".wish").textContent, "已想看"),
  );
  const saved = values.get(personal);
  assert.deepEqual(JSON.parse(saved).wishes, [147]);
  const second = tab(t, "/framebound", { values });
  await waitFor(t, () =>
    assert.equal(second.document.querySelector(".wish")?.textContent, "已想看"),
  );
  second.document.querySelector(".wish").click();
  await waitFor(t, () =>
    assert.deepEqual(JSON.parse(values.get(personal)).wishes, []),
  );
  first.listeners.get(personal)(personal, saved, values.get(personal), true);
  await waitFor(t, () =>
    assert.equal(document.querySelector(".wish").textContent, "想看"),
  );
  for (const page of [first, second]) {
    assert.deepEqual(page.pageStorage, []);
    for (const [path, method] of page.requests) {
      assert.equal(method, "GET");
      assert.match(path, /^\/subject\/\d+\/$/);
    }
  }
});

test("the userscript previews both simulated lists before saving a confirmed import", async (t) => {
  const values = new Map();
  const profile =
    '<div id="db-global-nav"><div class="top-nav-info"><a href="/people/cinefan/">主页</a></div></div>';
  const row = (id, title) =>
    profile +
    '<div class="grid-view"><div class="item">' +
    '<div class="title"><a href="/subject/' +
    id +
    '/">' +
    title +
    "</a></div>" +
    '<span class="date">2026-01-01</span></div></div>';
  const { document, requests } = tab(t, "/framebound", {
    values,
    reply(path) {
      if (path === "/") return profile;
      if (path.startsWith("/people/cinefan/collect?"))
        return row("1291557", "花样年华");
      if (path.startsWith("/people/cinefan/wish?"))
        return row("1295399", "七武士");
      return "";
    },
  });
  const button = async (selector) => {
    await waitFor(t, () => assert.ok(document.querySelector(selector)));
    return document.querySelector(selector);
  };
  (await button(".coverage .source")).click();
  (await button("dialog .sync-box .outline")).click();
  const confirm = await button("dialog .notice .primary");
  assert.match(
    document.querySelector("dialog .notice").textContent,
    /「看过」1 条，匹配 1 条.*「想看」1 条，匹配 1 条/,
  );
  assert.equal(values.has(personal), false);
  confirm.click();
  await waitFor(t, () =>
    assert.equal(document.querySelector(".coverage strong").textContent, "1"),
  );
  const saved = JSON.parse(values.get(personal));
  assert.equal(saved.account, "cinefan");
  assert.equal(saved.synced[0].id, "1291557");
  assert.equal(saved.syncedWishes[0].id, "1295399");
  assert.ok(requests.every(([, method]) => method === "GET"));
});
