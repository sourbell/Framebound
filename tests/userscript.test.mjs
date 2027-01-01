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
  {
    values = new Map(),
    child = false,
    extra = "",
    reply,
    browserNav,
    reducedMotion = true,
    rotorCosine = 1,
  } = {},
) {
  const { document, window } = parseHTML(
    '<html><head></head><body><nav id="db-global-nav"><div class="global-nav-items">' +
      "<ul><li><a>豆品</a></li><li><a>其他</a></li></ul></div></nav>" +
      extra +
      "</body></html>",
  );
  document.fonts = { ready: Promise.resolve() };
  // Let React detect input events for controlled textareas in Linkedom.
  document.oninput = null;
  window.HTMLElement.prototype.hidePopover ??= () => {};
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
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
  const navigation = [],
    scrolls = [],
    requests = [],
    pageStorage = [],
    listeners = new Map(),
    timers = new Set();
  // Linkedom does not implement default browser navigation. Track both
  // explicit location changes and any link targeted by a bubbling click.
  location.reload = () => navigation.push("reload");
  location.assign = location.replace = (url) => navigation.push(String(url));
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (link && !event.defaultPrevented) navigation.push(link.href);
  });
  t.after(() => timers.forEach(clearTimeout));
  const sandbox = {
    document,
    navigation: browserNav,
    get location() {
      return location;
    },
    set location(value) {
      location.assign(value);
    },
    URL,
    URLSearchParams,
    crypto,
    AbortController,
    AbortSignal,
    reportError: (error) => assert.fail(error),
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLIFrameElement: window.HTMLIFrameElement,
    requestAnimationFrame: (callback) => setTimeout(() => callback(0), 0),
    cancelAnimationFrame: clearTimeout,
    innerWidth: 1200,
    innerHeight: 850,
    scrollY: 0,
    scrollTo: (...args) => {
      sandbox.scrollY = args[0]?.top ?? args[1] ?? 0;
      scrolls.push(args);
    },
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
    matchMedia: () => ({ matches: reducedMotion }),
    getComputedStyle: () => ({ fontSize: "36px" }),
    DOMMatrixReadOnly: class {
      m11 = rotorCosine;
    },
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
          text: async () => reply(url, options?.signal, options),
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
  return {
    document,
    location,
    run,
    requests,
    pageStorage,
    listeners,
    navigation,
    scrolls,
    scrollTo: sandbox.scrollTo,
  };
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

test("帧藏印记 opens the right shelf, poster and diary without changing the preferred list", async (t) => {
  const library = JSON.stringify({
    local: [{ key: "seen", spine: 147, date: "2024-05-19", note: "旧时光" }],
    synced: [],
    wishes: [],
    bindings: {},
  });
  const source = "afterimage.v1.catalogueSource";
  const values = new Map([
    [personal, library],
    [source, JSON.stringify("bfi-2022-directors")],
    ["afterimage.v1.catalogLayout", "wall"],
  ]);
  const open = async (link, title, shelf) => {
    const { document, navigation } = await readyTab(
      t,
      values,
      signedIn,
      "/framebound#subject/" + link,
    );
    const find = (selector) => document.querySelector(selector);
    assert.ok(find(".feature").textContent.includes(title));
    assert.ok(
      find(".rail .current").getAttribute("aria-label").startsWith(shelf),
    );
    assert.ok(
      find('.poster-tile[aria-current="true"]').textContent.includes(title),
    );
    assert.equal(values.get(personal), library);
    assert.equal(values.get(source), JSON.stringify("bfi-2022-directors"));
    assert.deepEqual(navigation, []);
    return find;
  };
  const cc = await open("1291557/criterion", "花样年华", "#0147 ");
  assert.equal(cc("dialog"), null);
  const critics = await open(
    "1291557/bfi-2022-critics",
    "花样年华",
    "第 5 名 ",
  );
  assert.equal(critics("dialog"), null);
  const letterboxd = await open("1291557/letterboxd-2026", "花样年华", "第 92 名 ");
  assert.match(letterboxd(".collection-label").textContent, /Letterboxd/);
  const diary = await open("1291557/diary", "花样年华", "并列第 9 名 ");
  assert.match(diary("dialog .timeline").textContent, /旧时光/);
  const member = await open("1307914/criterion", "无间道三部曲", "#1159 ");
  assert.ok(member('dialog[aria-label="无间道"]'));
  const external = await open("1292348/diary", "洛城机密", "第 1000 名 ");
  assert.ok(external('dialog[aria-label="洛城机密"]'));
});

test("帧藏印记 ignores unknown subjects, mismatched lists and malformed links", async (t) => {
  const values = new Map([
    [
      personal,
      JSON.stringify({
        local: [{ key: "normal", spine: 1317, date: "2024-02-10" }],
        synced: [],
        wishes: [],
        bindings: {},
      }),
    ],
  ]);
  for (const link of [
    "9999999999/diary",
    "1292348/criterion",
    "1291557/diary/extra",
  ]) {
    const { document } = await readyTab(
      t,
      values,
      signedIn,
      "/framebound#subject/" + link,
    );
    assert.match(
      document.querySelector(".rail .current").getAttribute("aria-label"),
      /^#1317 /,
    );
    assert.equal(document.querySelector("dialog"), null);
  }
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
  const mark = document.querySelector("header .wordmark img");
  const icon = await readFile(
    new URL("../public/art/icon.png", import.meta.url),
  );
  assert.equal(mark?.getAttribute("alt"), "");
  assert.equal(mark.src, document.querySelector("link[rel=icon]").href);
  assert.equal(mark.src, "data:image/png;base64," + icon.toString("base64"));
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
      assert.match(path, /^\/(?:subject\/\d+\/)?$/);
    }
  }
});

for (const [side, rotorCosine, yaw] of [
  ["front", 1, -7],
  ["halfway", 0, 86.5],
  ["back", -1, 180],
]) {
  test(
    "Esc reverses once from the " +
      side +
      " pose and holds the spine until unmount",
    async (t) => {
      const { document, listeners } = tab(t, "/framebound", {
        reducedMotion: false,
        rotorCosine,
      });
      await waitFor(t, () => assert.ok(listeners.has(personal)));
      const slot = document.querySelector(".rail .current");
      slot.getBoundingClientRect = () => ({
        x: 500,
        y: 400,
        width: 16,
        height: 120,
        left: 500,
        right: 516,
      });
      const motion = {
        playbackRate: 1,
        // The compositor acknowledges the new rate asynchronously.
        updatePlaybackRate: t.mock.fn(),
        playState: "finished",
        effect: { setKeyframes: t.mock.fn() },
        play: t.mock.fn(),
        cancel() {},
      };
      let timing;
      const create = document.createElement.bind(document);
      t.mock.method(document, "createElement", (...args) => {
        const el = create(...args);
        el.animate = (_, options) => {
          timing = options;
          return motion;
        };
        return el;
      });
      slot.click();
      await waitFor(t, () => assert.ok(timing));
      // Linkedom doesn't implement the browser's :popover-open state.
      const query = document.querySelector.bind(document);
      t.mock.method(document, "querySelector", (selector) =>
        selector === "[popover]:popover-open" ? null : query(selector),
      );
      if (side !== "front") {
        const flip = new document.defaultView.Event("keydown", {
          bubbles: true,
        });
        slot.dispatchEvent(Object.assign(flip, { key: "f" }));
        await waitFor(t, () =>
          assert.ok(query('.case-flip[aria-pressed="true"]')),
        );
      }
      for (let i = 0; i < 2; i++) {
        const esc = new document.defaultView.Event("keydown", {
          bubbles: true,
        });
        slot.dispatchEvent(Object.assign(esc, { key: "Escape" }));
      }
      assert.equal(motion.updatePlaybackRate.mock.callCount(), 1);
      assert.ok(motion.updatePlaybackRate.mock.calls[0].arguments[0] < 0);
      assert.equal(motion.playbackRate, 1);
      assert.equal(motion.play.mock.callCount(), 1);
      const frames = motion.effect.setKeyframes.mock.calls[0].arguments[0];
      assert.ok(frames.at(-1).transform.includes("rotateY(" + yaw + "deg)"));
      assert.ok(frames[0].transform.includes("rotateY(90deg)"));
      // Only the start of the timeline should persist: the end belongs to CSS hover.
      assert.equal(timing.fill, "backwards");
      motion.onfinish();
      await waitFor(t, () => assert.ok(!document.querySelector(".edition")));
    },
  );
}

test("碟盒翻面读取这一部的观影历程，换片和收回后从正面开始", async (t) => {
  const library = JSON.stringify({
    local: [
      { spine: 147, key: "first", date: "2015-04-19", note: "旧札记" },
      { spine: 147, key: "again", date: "2021-08-02", note: "红色的窗帘" },
      { spine: 147, key: "latest", date: "2024-02-15" },
    ],
    synced: [{ id: "1299485", title: "朱丽叶与魔鬼", date: "" }],
    wishes: [148],
    bindings: {},
    rewatchSlips: { 147: "下次听脚步声" },
  });
  const values = new Map([[personal, library]]);
  const { document, navigation } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const flip = async (query = find) => {
    const control = (state) =>
      query('.case-flip[aria-pressed="' + state + '"]');
    await waitFor(t, () => assert.ok(control(false)));
    control(false).click();
    await waitFor(t, () => assert.ok(control(true)));
    assert.ok(!query("dialog"));
    return query(".case-back").textContent;
  };

  find(".rail .current").click();
  const back = await flip();
  assert.match(back, /花样年华/);
  assert.match(back, /2015\.04\.19/);
  assert.match(back, /3\s*次/);
  assert.match(back, /红色的窗帘/);
  assert.doesNotMatch(back, /旧札记/);
  assert.match(back, /下次听脚步声/);
  for (const rank of [147, 5, 9, 17])
    assert.match(back, new RegExp("#0*" + rank + "(?!\\d)"));
  find(".case-flip").click();
  assert.equal(await flip(), back);

  find('.rail .spine[aria-label^="#0148 "]').click();
  const next = await flip();
  assert.match(next, /士兵叙事歌/);
  assert.match(next, /想看/);
  assert.doesNotMatch(next, /红色的窗帘|下次听脚步声|2015\.04\.19/);
  find(".case-return").click();
  await waitFor(t, () => assert.ok(!find(".edition")));
  find(".rail .current").click();
  assert.equal(await flip(), next);
  find('.rail .spine[aria-label^="#0149 "]').click();
  await waitFor(t, () =>
    assert.ok(find('.rail .current[aria-label^="#0149 "]')),
  );
  const undated = await flip();
  assert.match(undated, /日期未知/);
  assert.match(undated, /1\s*次/);
  find(".case-hit").click();
  await waitFor(t, () => assert.ok(find('dialog[aria-label="朱丽叶与魔鬼"]')));

  const bfi = await readyTab(
    t,
    values,
    signedIn,
    "/framebound#subject/1291557/bfi-2022-critics",
  );
  const poll = (selector) => bfi.document.querySelector(selector);
  poll(".rail .current").click();
  const pollBack = await flip(poll);
  assert.match(pollBack, /#0?147/);
  assert.match(pollBack, /红色的窗帘/);
  assert.match(pollBack, /下次听脚步声/);
  assert.equal(values.get(personal), library);
  assert.deepEqual(navigation, []);
});

test("全部片目 switches between list and wall without leaving Framebound", async (t) => {
  const values = new Map();
  const key = "afterimage.v1.catalogLayout";
  const open = () => tab(t, "/framebound", { values });
  const control = (page, name) =>
    page.document.querySelector('.layout-switch [aria-label="' + name + '"]');
  const check = async (page, layout) => {
    const wall = layout === "wall";
    await waitFor(t, () => {
      assert.equal(
        control(page, "列表")?.getAttribute("aria-pressed"),
        String(!wall),
      );
      assert.equal(
        control(page, "海报墙")?.getAttribute("aria-pressed"),
        String(wall),
      );
      assert.ok(
        page.document.querySelector(
          wall ? ".poster-wall > [data-work]" : ".catalog-list > [data-work]",
        ),
      );
    });
    assert.equal(page.location.href, origin + "/framebound");
    assert.deepEqual(page.navigation, []);
    assert.deepEqual(page.scrolls, []);
    assert.deepEqual(page.pageStorage, []);
    assert.ok(page.requests.every(([, method]) => method === "GET"));
    assert.equal(values.has(personal), false);
  };
  const first = open();
  await check(first, "list");
  const root = first.document.querySelector("#root");
  const anchor = root.querySelector(".catalog-anchor");
  let browsed = false;
  anchor.scrollIntoView = () => {
    browsed = true;
  };
  Array.from(root.querySelectorAll("nav .tab"))
    .find((button) => button.textContent === "全部片目")
    .click();
  await waitFor(t, () => assert.equal(browsed, true));
  for (const layout of ["wall", "list", "wall"]) {
    control(first, layout === "wall" ? "海报墙" : "列表")
      .querySelector("span")
      .click();
    await check(first, layout);
    assert.equal(values.get(key), layout);
    assert.equal(first.document.querySelector("#root"), root);
  }
  const second = open();
  await check(second, "wall");
  control(second, "列表").click();
  await check(second, "list");
  assert.equal(values.get(key), "list");
  await check(open(), "list");
});

test("片单交集 keeps ranks and watch filters across layouts, collapse and reset", async (t) => {
  const library = JSON.stringify({
    local: [{ spine: 147, key: "seen", date: "2024-03-15" }],
    wishes: [2],
    synced: [],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  const { document, navigation } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const click = (selector) => find(selector).click();
  const checked = () =>
    document.querySelectorAll(
      '.intersection-panel button[data-source][aria-pressed="true"]',
    ).length;
  const love = '[data-work="147"]';
  const samurai = '[data-work="2"]';
  click(".intersection-trigger");
  await waitFor(t, () => assert.ok(find(".intersection-panel")));
  assert.equal(checked(), 0);
  click('.intersection-panel [data-source="bfi-2022-critics"]');
  await waitFor(t, () => assert.equal(checked(), 1));
  assert.match(find(".intersection-count").textContent, /157\s*部/);
  assert.match(find(love + " .cross-ranks").textContent, /5/);
  click(".intersection-all");
  await waitFor(t, () => assert.equal(checked(), 4));
  assert.match(find(".intersection-count").textContent, /48\s*部/);
  assert.deepEqual(
    Array.from(find(love + " .cross-ranks").children, (el) => el.textContent),
    ["影评人 #5", "导演 #9", "TSPDT #17", "Letterboxd #92"],
  );
  click(".intersection-trigger");
  await waitFor(t, () =>
    assert.ok(find('.intersection-trigger[aria-expanded="false"]')),
  );
  click('.layout-switch [aria-label="海报墙"]');
  await waitFor(t, () =>
    assert.ok(find(".poster-wall " + love + " .cross-ranks")),
  );
  click(love);
  await waitFor(t, () => assert.ok(find('dialog[aria-label="花样年华"]')));
  click("dialog .close");
  await waitFor(t, () => assert.ok(!find("dialog")));
  click(".intersection-trigger");
  await waitFor(t, () => assert.equal(checked(), 4));
  click('.intersection-panel [data-state="未看"]');
  await waitFor(t, () => assert.ok(!find(love)));
  assert.match(find(samurai).textContent, /想看/);
  assert.ok(find(samurai + " .cross-ranks"));
  click(".intersection-reset");
  await waitFor(t, () => assert.ok(!find(".cross-ranks")));
  assert.equal(checked(), 0);
  assert.equal(
    find('.filter-scopes [aria-pressed="true"]').textContent,
    "未看",
  );
  assert.equal(values.get(personal), library);
  assert.deepEqual(navigation, []);
});

test("导演放映室 merges cross-list viewings without moving the CC shelf or losing its filter", async (t) => {
  const library = JSON.stringify({
    local: [
      { spine: 147, key: "first", date: "2022-04-09" },
      { spine: 147, key: "again", date: "2024-03-15" },
    ],
    synced: [{ id: "1292679", title: "春光乍泄", date: "2023-05-07" }],
    wishes: [453],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  const { document, navigation } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const works = () => Array.from(document.querySelectorAll("button.room-work"));
  const filter = (name) => find(`.room-filter button[data-state="${name}"]`);
  const shelf = () => find(".rail .current").getAttribute("aria-label");
  assert.match(shelf(), /#0147 花样年华/);
  find(".byline .director-link").click();
  await waitFor(t, () =>
    assert.match(
      find("dialog.director-room .room-name")?.textContent,
      /王家卫/,
    ),
  );
  assert.equal(works().length, 5);
  assert.ok(works().some((work) => work.textContent.includes("堕落天使")));
  assert.ok(find('button.room-work[data-key="147"]'));
  filter("已看").click();
  await waitFor(t, () => assert.equal(works().length, 2));
  assert.ok(find('button.room-work[data-key="147"]'));
  works()
    .find((work) => work.textContent.includes("春光乍泄"))
    .click();
  await waitFor(t, () =>
    assert.match(
      find('dialog.wide[aria-label="春光乍泄"] .journal-head')?.textContent,
      /看过 1 次/,
    ),
  );
  assert.match(find("dialog.wide .timeline").textContent, /2023\.05\.07.*豆瓣/);
  find("dialog.wide .close").click();
  await waitFor(t, () => assert.ok(!find("dialog.wide")));
  assert.equal(filter("已看").getAttribute("aria-pressed"), "true");
  assert.equal(works().length, 2);
  filter("想看").click();
  await waitFor(t, () => assert.equal(works().length, 1));
  assert.equal(works()[0].dataset.key, "453");
  filter("未看").click();
  await waitFor(t, () => assert.equal(works().length, 3));
  assert.ok(!find('button.room-work[data-key="147"]'));
  filter("全部").click();
  await waitFor(t, () => assert.equal(works().length, 5));
  find("dialog.director-room .room-close").click();
  await waitFor(t, () => assert.ok(!find("dialog")));
  assert.match(shelf(), /#0147 花样年华/);
  assert.equal(values.get(personal), library);
  assert.deepEqual(navigation, []);
});

test("导演放映室 uses # for all five labels and keeps ties in the tooltip", async (t) => {
  const library = JSON.stringify({
    local: [{ spine: 1134, key: "bull", date: "2024-04-15" }],
    synced: [],
    wishes: [],
    bindings: {},
  });
  const { document } = await readyTab(t, new Map([[personal, library]]));
  document.querySelector(".byline .director-link").click();
  const ranks = () =>
    document.querySelector('.room-work[data-key="1134"] .cross-ranks');
  await waitFor(t, () => assert.ok(ranks()));
  assert.deepEqual(
    Array.from(ranks().children, (el) => el.textContent),
    ["CC #1134", "影评人 #129", "导演 #22", "TSPDT #35", "Letterboxd #337"],
  );
  assert.match(ranks().children[1].title, /并列第 129 名/);
  assert.match(ranks().children[2].title, /并列第 22 名/);
  assert.doesNotMatch(ranks().children[3].title, /并列/);
});

test("导演放映室 switches directors from the toolbar without changing the underlying film", async (t) => {
  const { document, navigation } = await readyTab(t, new Map());
  const find = (selector) => document.querySelector(selector);
  const shelf = () => find(".rail .current").getAttribute("aria-label");
  const original = shelf();
  find('.tools [aria-label="导演放映室"]').click();
  await waitFor(t, () => assert.ok(find(".room-switch")));
  find(".room-switch").click();
  await waitFor(t, () => assert.ok(find(".room-search input")));
  const search = find(".room-search input");
  search.value = "黑泽明";
  search.dispatchEvent(
    new document.defaultView.Event("input", { bubbles: true }),
  );
  await waitFor(t, () =>
    assert.match(find(".room-choice")?.textContent, /黑泽明/),
  );
  find(".room-choice").click();
  await waitFor(t, () =>
    assert.match(find(".room-name")?.textContent, /黑泽明/),
  );
  assert.ok(find('button.room-work[data-key="2"]'));
  assert.equal(shelf(), original);
  assert.deepEqual(navigation, []);
});

function diaryDates() {
  const now = new Date();
  const year = now.getFullYear();
  const localDate = (y, d = now.getDate()) =>
    new Date(Date.UTC(y, now.getMonth(), d)).toISOString().slice(0, 10);
  const today = localDate(year);
  const past = [];
  // On February 29 skip years where that date would roll over to March.
  for (let y = year - 1; past.length < 2; y--) {
    const date = localDate(y);
    if (date.slice(5) === today.slice(5)) past.push(date);
  }
  const other = localDate(year - 1, now.getDate() === 1 ? 2 : 1);
  return { today, recent: past[0], earlier: past[1], other };
}

async function anniversaryTab(t, local, synced = []) {
  const library = JSON.stringify({ local, synced, wishes: [], bindings: {} });
  const values = new Map([[personal, library]]);
  const { document, navigation } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const dialog = () => find('dialog[aria-label="那年的今天"]');
  const open = async () => {
    find('header button[aria-label="那年的今天"]').click();
    await waitFor(t, () => assert.ok(dialog()));
  };
  const keys = () =>
    Array.from(
      dialog().querySelectorAll("button[data-anniversary-entry]"),
      (button) => button.dataset.anniversaryEntry,
    );
  t.after(() => {
    assert.deepEqual(navigation, []);
    assert.equal(values.get(personal), library);
  });
  return { document, find, dialog, open, keys };
}

test("那年的今天 opens the exact viewing across years and lists, then returns to the same day", async (t) => {
  const { today, recent, earlier, other } = diaryDates();
  const { find, open, keys, dialog } = await anniversaryTab(
    t,
    [
      { spine: 147, date: today, key: "now" },
      { spine: 147, date: other, key: "other" },
      { spine: 147, date: recent, key: "rewatch", note: "重看那场雨" },
      { spine: 147, date: earlier, key: "first", note: "初见旗袍" },
    ],
    [{ id: "1292679", title: "春光乍泄", date: earlier }],
  );
  await open();
  const expected = ["db1292679", "first", "rewatch"];
  assert.deepEqual(keys().sort(), expected);
  for (const [key, title, text] of [
    ["first", "花样年华", /初看.*初见旗袍/],
    ["db1292679", "春光乍泄", /豆瓣/],
  ]) {
    dialog().querySelector(`button[data-anniversary-entry="${key}"]`).click();
    const detail = () => find(`dialog[aria-label="${title}"]`);
    await waitFor(t, () =>
      assert.match(
        detail()?.querySelector('.timeline [aria-current="true"]')?.textContent,
        text,
      ),
    );
    assert.ok(dialog());
    Array.from(detail().querySelectorAll("button"))
      .find((button) => button.textContent.includes("返回那年的今天"))
      .click();
    await waitFor(t, () => assert.ok(!detail()));
    assert.deepEqual(keys().sort(), expected);
  }
});

test("那年的今天 in 观影历程 keeps the empty day distinct from its nearest recorded day", async (t) => {
  const { other } = diaryDates();
  const { document, find, open, dialog, keys } = await anniversaryTab(t, [
    { spine: 147, date: other, key: "nearby" },
  ]);
  Array.from(document.querySelectorAll("header nav button"))
    .find((button) => button.textContent === "观影历程")
    .click();
  await waitFor(t, () => assert.ok(find('[data-record="nearby"]')));
  await open();
  const empty = () => {
    assert.match(dialog().textContent, /往年的这一天还没有观影记录/);
    assert.deepEqual(keys(), []);
  };
  empty();
  dialog().querySelector('button[aria-label="查看最近的观影日"]').click();
  await waitFor(t, () => assert.deepEqual(keys(), ["nearby"]));
  dialog().querySelector('button[aria-label="回到今天"]').click();
  await waitFor(t, empty);
  assert.ok(find('[data-record="nearby"]'));
});

test("那年的今天 keeps whole-box and individual film histories separate", async (t) => {
  const { recent, earlier, today } = diaryDates();
  const { find, open, keys, dialog } = await anniversaryTab(
    t,
    [
      { spine: 147, date: today, key: "shelf" },
      { spine: 1159, date: earlier, key: "trilogy", note: "整套札记" },
    ],
    [{ id: "1307914", title: "无间道", date: recent }],
  );
  const shelf = () => find(".rail .current").getAttribute("aria-label");
  const initial = shelf();
  await open();
  assert.deepEqual(keys(), ["db1307914", "trilogy"]);
  dialog().querySelector('[data-anniversary-entry="trilogy"]').click();
  const box = 'dialog[aria-label="无间道三部曲"]';
  await waitFor(t, () => assert.ok(find(box + " .program-name")));
  assert.match(find(box + " .timeline").textContent, /整套札记/);
  find(box + " .program-name")
    .closest("button")
    .click();
  const film = 'dialog[aria-label="无间道"]';
  await waitFor(t, () => assert.ok(find(film + " .timeline")));
  assert.match(find(film + " .timeline").textContent, /豆瓣/);
  assert.doesNotMatch(find(film + " .timeline").textContent, /整套札记/);
  find(film + " .program-back").click();
  await waitFor(t, () => assert.ok(find(box + " .program-back")));
  find(box + " .program-back").click();
  await waitFor(t, () => assert.ok(!find(box)));
  assert.deepEqual(keys(), ["db1307914", "trilogy"]);
  assert.equal(shelf(), initial);
});

test("那年的今天 never substitutes this year's viewing for a past memory", async (t) => {
  const { today } = diaryDates();
  const { open, keys, dialog } = await anniversaryTab(t, [
    { spine: 147, date: today, key: "now" },
  ]);
  await open();
  assert.deepEqual(keys(), []);
  assert.ok(!dialog().querySelector('button[aria-label="查看最近的观影日"]'));
});

test("重看夹笺 follows the film until a rewatch is saved, independently of its 札记", async (t) => {
  const library = {
    local: [
      { spine: 147, date: "2024-03-15", key: "again", note: "那场雨" },
      { spine: 147, date: "2022-04-09", key: "first" },
    ],
    synced: [{ id: "1292679", title: "春光乍泄", date: "2023-05-07" }],
    wishes: [],
    bindings: {},
  };
  const values = new Map([[personal, JSON.stringify(library)]]);
  const { document, navigation } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const saved = () => JSON.parse(values.get(personal));
  const slip = "下次留意楼梯间的脚步声";
  const event = (type) =>
    new document.defaultView.Event(type, { bubbles: true, cancelable: true });
  function type(label, text) {
    const field = find(`textarea[aria-label="${label}"]`);
    // Simulate typing rather than calling React's instance value setter.
    const proto = Object.getPrototypeOf(field);
    Object.getOwnPropertyDescriptor(proto, "value").set.call(field, text);
    field.dispatchEvent(event("input"));
  }
  function submit(button) {
    // Linkedom doesn't perform a submit button's default action.
    const form = button.closest("form");
    if (form && button.type !== "button") form.dispatchEvent(event("submit"));
    else button.click();
  }

  Array.from(document.querySelectorAll("header nav button"))
    .find((button) => button.textContent === "观影历程")
    .click();
  await waitFor(t, () => assert.ok(find('[data-record="again"]')));
  find('[data-record="again"]').click();
  await waitFor(t, () => assert.ok(find(".slip-add")));
  find(".slip-add").click();
  await waitFor(t, () => assert.ok(find(".slip-save")));
  type("重看夹笺", slip);
  await waitFor(t, () => assert.ok(!find(".slip-save").disabled));
  submit(find(".slip-save"));
  await waitFor(t, () => assert.ok(find(".slip-edit")));
  assert.deepEqual(saved(), { ...library, rewatchSlips: { 147: slip } });
  find("dialog .close").click();
  await waitFor(t, () => assert.ok(!find("dialog")));
  Array.from(document.querySelectorAll(".journey-bar button"))
    .find((button) => button.textContent.includes("重看夹笺"))
    .click();
  await waitFor(t, () =>
    assert.equal(document.querySelectorAll(".watch-entry").length, 1),
  );
  assert.ok(find(".watch-entry").textContent.includes(slip));
  find(".watch-entry").click();
  await waitFor(t, () => assert.ok(find(".journal-head .outline")));
  const rewatch = async () => {
    find(".journal-head .outline").click();
    await waitFor(t, () => assert.ok(find(".slip-reminder")));
    assert.ok(find(".slip-reminder").textContent.includes(slip));
    assert.ok(find('.slip-reminder input[type="checkbox"]').checked);
  };
  await rewatch();
  find('.footer button[type="button"]').click();
  await waitFor(t, () => assert.ok(find(".slip-edit")));
  assert.deepEqual(saved(), { ...library, rewatchSlips: { 147: slip } });
  await rewatch();
  submit(find(".footer .primary"));
  await waitFor(t, () => assert.ok(find(".timeline .slip-archive")));
  assert.ok(find(".timeline .slip-archive").textContent.includes(slip));
  assert.equal(saved().rewatchSlips?.[147], undefined);
  assert.equal(saved().local[0].rewatchSlip, slip);
  find(".timeline .entry").click();
  await waitFor(t, () => assert.ok(find('textarea[aria-label="观影札记"]')));
  type("观影札记", "原来是两个人的脚步声");
  await waitFor(t, () =>
    assert.match(find(".footer .primary").textContent, /保存/),
  );
  submit(find(".footer .primary"));
  await waitFor(t, () => assert.ok(find(".timeline .slip-archive")));
  assert.equal(saved().local[0].note, "原来是两个人的脚步声");
  assert.equal(saved().local[0].rewatchSlip, slip);
  assert.deepEqual(saved().local.slice(1), library.local);
  assert.deepEqual(navigation, []);
});

test("保留夹笺：补记旧日期或主动取消归档时，不把夹笺移入记录", async (t) => {
  const values = new Map([
    [
      personal,
      JSON.stringify({
        local: [{ spine: 147, date: "2024-03-15", key: "later" }],
        rewatchSlips: { 147: "留意配乐" },
        synced: [],
        wishes: [],
        bindings: {},
      }),
    ],
  ]);
  const { document } = await readyTab(t, values);
  const find = (selector) => document.querySelector(selector);
  const event = (type) =>
    new document.defaultView.Event(type, { bubbles: true, cancelable: true });
  Array.from(document.querySelectorAll("header nav button"))
    .find((button) => button.textContent === "观影历程")
    .click();
  await waitFor(t, () => assert.ok(find('[data-record="later"]')));
  find('[data-record="later"]').click();
  for (const backdate of [true, false]) {
    await waitFor(t, () => assert.ok(find(".journal-head .outline")));
    find(".journal-head .outline").click();
    await waitFor(t, () => assert.ok(find(".slip-reminder input")));
    if (backdate) {
      const date = find(".date-label input");
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(date),
        "value",
      ).set.call(date, "2022-04-09");
      date.dispatchEvent(event("input"));
      await waitFor(t, () => assert.ok(!find(".slip-reminder input")));
    } else {
      const check = find(".slip-reminder input");
      check.checked = false;
      check.click();
      await waitFor(t, () =>
        assert.match(find(".slip-reminder").textContent, /留到下次/),
      );
    }
    find(".footer").closest("form").dispatchEvent(event("submit"));
    await waitFor(t, () => assert.ok(find(".slip-edit")));
    const data = JSON.parse(values.get(personal));
    assert.equal(data.rewatchSlips[147], "留意配乐");
    assert.equal(data.local.length, backdate ? 2 : 3);
    assert.equal(data.local[0].rewatchSlip, undefined);
  }
});

async function reviewDiary(
  t,
  privateMark,
  original,
  repeatDate,
  series = false,
) {
  const local = [
    {
      key: "db1291557",
      source: "豆瓣",
      id: "1291557",
      spine: 147,
      date: "2020-02-14",
      note: "初看时的私人感受",
    },
  ];
  if (repeatDate)
    local.push({
      key: "repeat",
      spine: 147,
      date: repeatDate,
      type: "声音",
      note: "楼梯间的高跟鞋声",
      rewatchSlip: "给下次的自己",
    });
  const library = JSON.stringify({
    account: "cinefan",
    synced: [
      series
        ? { id: "2373195", title: "绝命毒师 第一季", date: "2020-02-14" }
        : { id: "1291557", title: "花样年华", date: "2020-02-14" },
    ],
    local,
    wishes: [],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  const writes = [];
  if (series) {
    values.set("afterimage.v1.catalogueSource", JSON.stringify("series"));
    values.set("afterimage.v1.seriesList", JSON.stringify("imdb"));
  }
  const id = series ? "2373195" : "1291557";
  const subject = "/subject/" + id + "/";
  const interest = "/j/subject/" + id + "/interest";
  const page = tab(
    t,
    series ? "/framebound" : "/framebound#subject/1291557/diary",
    {
      values,
      reply(path, _, options) {
        if (path === subject)
          return (
            signedIn("/") +
            '<meta property="og:url" content="' +
            origin +
            subject +
            '">' +
            '<div id="interest_sect_level"><a name="pbtn-' +
            id +
            '" class="collect_btn"></a>' +
            '<form class="miniform" method="post" action="remove"><input name="ck" value="sample"></form></div>'
          );
        if (path !== interest) return signedIn(path);
        if (options.method === "POST") {
          writes.push(Object.fromEntries(options.body));
          return JSON.stringify({ r: 0 });
        }
        // The read-back uses the actual submitted text; sharing is preselected.
        return JSON.stringify({
          interest_status: "collect",
          tags: [],
          my_tags: [],
          popular_tags: [],
          html:
            '<form method="post" action="' +
            interest +
            '">' +
            '<input type="radio" name="interest" value="wish">' +
            '<input type="radio" name="interest" value="collect" checked>' +
            '<input type="hidden" name="rating" value="4">' +
            '<input type="hidden" name="foldcollect" value="F">' +
            '<input type="text" name="tags">' +
            '<textarea name="comment" maxlength="350">' +
            (writes.at(-1)?.comment ?? original) +
            "</textarea>" +
            '<input type="checkbox" name="private"' +
            (privateMark ? " checked" : "") +
            ">" +
            '<input type="checkbox" name="share-shuo" value="douban" checked>' +
            '<input type="checkbox" name="share-sina" value="sina" checked></form>',
        });
      },
    },
  );
  const find = (selector) => page.document.querySelector(selector);
  await waitFor(t, () =>
    assert.ok(find(series ? ".tv-volumes .watched" : ".timeline .entry")),
  );
  assert.ok(!page.requests.some(([path]) => path === interest));
  t.after(() => {
    assert.deepEqual(
      page.requests.filter(([, method]) => method !== "GET"),
      writes.map(() => [interest, "POST"]),
    );
  });
  return { page, find, values, library, writes };
}

async function reviewTab(t, privateMark, original = "旧短评") {
  const { page, find, values, library, writes } = await reviewDiary(
    t,
    privateMark,
    original,
    "2026-06-28",
  );
  const expected = original + "\n\n2026.06.28 重看 · 楼梯间的高跟鞋声";
  find(".review-open").click();
  await waitFor(t, () =>
    assert.equal(find(".review-preview")?.textContent, expected),
  );
  assert.ok(page.requests.every(([, method]) => method === "GET"));
  assert.equal(
    page.document.querySelectorAll(".review-choices input").length,
    2,
  );
  t.after(() => assert.equal(values.get(personal), library));
  return { find, writes, expected };
}

async function saveAndPreview(t, { page, find }, note) {
  const event = (type) =>
    new page.document.defaultView.Event(type, {
      bubbles: true,
      cancelable: true,
    });
  await waitFor(t, () => assert.ok(find(".review-after-save input")));
  const check = find(".review-after-save input");
  assert.ok(!check.checked);
  const date = find(".date-label input").value;
  const field = find('textarea[aria-label="观影札记"]');
  Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value",
  ).set.call(field, note);
  field.dispatchEvent(event("input"));
  await waitFor(t, () =>
    assert.match(find(".footer .primary").textContent, /^保存(札记|修改)$/),
  );
  check.checked = true;
  check.click();
  await waitFor(t, () =>
    assert.equal(find(".footer .primary").textContent, "保存并预览"),
  );
  find(".footer").closest("form").dispatchEvent(event("submit"));
  await waitFor(t, () => assert.ok(find(".review-preview")));
  return date;
}

test("重看保存后预览需主动勾选，只选本次札记；取消不写豆瓣且保留本地记录", async (t) => {
  const diary = await reviewDiary(t, true, "旧短评", "2021-06-28");
  const { page, find, values, library, writes } = diary;
  find(".journal-head .outline").click();
  const note = "这次留意到了雨声";
  const date = await saveAndPreview(t, diary, note);
  assert.equal(
    find(".review-preview").textContent,
    `旧短评\n\n${date.replaceAll("-", ".")} 重看 · ${note}`,
  );
  const choices = Array.from(
    page.document.querySelectorAll(".review-choices input"),
  );
  assert.equal(choices.length, 3);
  assert.equal(choices.filter((input) => input.checked).length, 1);
  const saved = JSON.parse(values.get(personal));
  assert.equal(saved.local[0].note, note);
  assert.equal(saved.local[0].date, date);
  assert.deepEqual(saved.local.slice(1), JSON.parse(library).local);
  find(".review-cancel").click();
  await waitFor(t, () => assert.ok(!find(".review-panel")));
  assert.deepEqual(writes, []);
  assert.deepEqual(JSON.parse(values.get(personal)), saved);
});

async function confirmPublicReview(t, { find, writes }, expected) {
  assert.equal(writes.length, 0);
  find(".review-submit").click();
  await waitFor(t, () => assert.ok(find(".review-confirm")));
  assert.match(find(".review-panel").textContent, /公开/);
  assert.equal(writes.length, 0);
  find(".review-confirm").click();
  await waitFor(t, () => assert.ok(find(".review-success")));
  assert.equal(writes.length, 1);
  assert.equal(writes[0].comment, expected);
  assert.equal(writes[0].rating, "4");
  for (const key of ["private", "share-shuo", "share-sina"])
    assert.ok(!Object.hasOwn(writes[0], key));
}

test("公开短评只在再次确认后追加重看札记，不分享广播或微博", async (t) => {
  const review = await reviewTab(t, false);
  await confirmPublicReview(t, review, review.expected);
});

for (const [format, lines] of [
  [
    "旧版重看",
    ["【帧藏·重看】", "2021-06-28｜声音：楼梯间的高跟鞋声", "【/帧藏】"],
  ],
  [
    "旧版观影札记",
    [
      "【帧藏·观影札记】",
      "2021-06-28｜重看｜声音：楼梯间的高跟鞋声",
      "2020-02-14｜初看｜一句话：初看时的私人感受",
      "【/帧藏】",
    ],
  ],
  [
    "简版",
    [
      "2021.06.28 重看 · 楼梯间的高跟鞋声",
      "2020.02.14 初看 · 初看时的私人感受",
    ],
  ],
]) {
  test(`${format}：编辑唯一的本地初看，公开确认后以简版写入，保留豆瓣上的重看和原文`, async (t) => {
    const original = ["原有短评", "", ...lines, "短评后记"].join("\n");
    const diary = await reviewDiary(t, false, original);
    const { page, find, values } = diary;
    assert.equal(page.document.querySelectorAll(".timeline .entry").length, 1);
    find(".timeline .entry").click();
    const note = "记得他们在雨中等车。";
    const expected = [
      "原有短评",
      "",
      "2021.06.28 重看 · 楼梯间的高跟鞋声",
      "2020.02.14 初看 · 记得他们在雨中等车。",
      "短评后记",
    ].join("\n");
    await saveAndPreview(t, diary, note);
    assert.equal(find(".review-preview").textContent, expected);
    assert.equal(JSON.parse(values.get(personal)).local[0].note, note);
    await confirmPublicReview(t, diary, expected);
  });
}

test("仅自己可见的短评允许预览后取消，不写回豆瓣", async (t) => {
  const { find, writes } = await reviewTab(t, true);
  assert.ok(!find(".review-submit").disabled);
  const dateOnly = find(".review-heading input");
  dateOnly.checked = true;
  dateOnly.click();
  await waitFor(t, () =>
    assert.equal(
      find(".review-preview").textContent,
      "旧短评\n\n2026.06.28 重看",
    ),
  );
  find(".review-cancel").click();
  await waitFor(t, () => assert.ok(!find(".review-panel")));
  assert.deepEqual(writes, []);
});

test("超过豆瓣 350 字仍预览完整原短评与札记，但不能提交", async (t) => {
  const { find, writes } = await reviewTab(t, true, "影".repeat(340));
  assert.ok(find(".review-submit").disabled);
  assert.deepEqual(writes, []);
});

test("late injection blocks only the 404 countdown, not normal navigation", async (t) => {
  const browserNav = new EventTarget();
  const page = tab(t, "/framebound", {
    extra: '<span id="f3s">3</span>秒后 <a href="/">返回首页</a>',
    browserNav,
  });
  const navigate = (overrides = {}) => {
    const event = Object.assign(new Event("navigate", { cancelable: true }), {
      destination: { url: origin + "/" },
      navigationType: "push",
      userInitiated: false,
      sourceElement: null,
      ...overrides,
    });
    return browserNav.dispatchEvent(event);
  };
  await waitFor(t, () =>
    assert.ok(page.document.querySelector(".layout-switch")),
  );
  page.document.querySelector('[aria-label="海报墙"]').click();
  await waitFor(t, () =>
    assert.ok(page.document.querySelector(".poster-wall")),
  );
  assert.equal(navigate({ userInitiated: true }), true);
  assert.equal(navigate({ navigationType: "traverse" }), true);
  assert.equal(
    navigate({
      sourceElement: page.document.querySelector('a[aria-label="返回豆瓣"]'),
    }),
    true,
  );
  assert.equal(
    navigate({ destination: { url: origin + "/subject/1291557/" } }),
    true,
  );
  assert.equal(
    navigate(),
    false,
    "Douban's old timer should not replace the catalogue",
  );
  assert.equal(navigate(), true, "do not keep intercepting future navigations");
});

function signedIn(path) {
  const profile =
    '<div id="db-global-nav"><div class="top-nav-info"><a href="/people/cinefan/">主页</a></div></div>';
  if (path === "/") return profile;
  const row = (id, title) =>
    profile +
    '<div class="grid-view"><div class="item">' +
    '<div class="title"><a href="/subject/' +
    id +
    '/">' +
    title +
    "</a></div>" +
    '<span class="date">2026-01-01</span></div></div>';
  if (path.startsWith("/people/cinefan/collect?"))
    return row("1291557", "花样年华");
  if (path.startsWith("/people/cinefan/wish?")) return row("1295399", "七武士");
  return "";
}

async function readyTab(t, values, reply = signedIn, path = "/framebound") {
  const page = tab(t, path, { values, reply });
  // Wait for the real app's passive effects, not just the first DOM paint.
  await waitFor(t, () => assert.ok(page.listeners.has(personal)));
  await new Promise(setImmediate);
  t.after(() =>
    assert.ok(page.requests.every(([, method]) => method === "GET")),
  );
  return page;
}

const lists = (page) =>
  page.requests
    .map(([path]) => path.split("?")[0])
    .filter((path) => path.startsWith("/people/"));
const bannerButton = (page, name) =>
  Array.from(page.document.querySelectorAll(".first-sync button")).find(
    (button) => button.textContent.includes(name),
  );

async function confirmImport(t, { document }, values, previous) {
  await waitFor(t, () =>
    assert.ok(document.querySelector("dialog .notice .primary")),
  );
  assert.equal(values.get(personal), previous);
  assert.match(
    document.querySelector("dialog .notice").textContent,
    /「看过」1 条，匹配 1 条.*「想看」1 条，匹配 1 条/,
  );
  document.querySelector("dialog .notice .primary").click();
  await waitFor(t, () =>
    assert.equal(document.querySelector(".coverage strong").textContent, "1"),
  );
  const saved = JSON.parse(values.get(personal));
  assert.equal(saved.account, "cinefan");
  assert.equal(saved.synced[0].id, "1291557");
  assert.equal(saved.syncedWishes[0].id, "1295399");
}

for (const route of ["/framebound", "/criterion"]) {
  test(
    route +
      ": first visit reads both lists once and waits for explicit confirmation",
    async (t) => {
      const values = new Map();
      const page = await readyTab(t, values, signedIn, route);
      await waitFor(t, () => assert.ok(bannerButton(page, "查看并导入")));
      assert.ok(!page.document.querySelector("dialog"));
      assert.equal(
        page.document.querySelector(".coverage strong").textContent,
        "0",
      );
      assert.deepEqual(lists(page), [
        "/people/cinefan/collect",
        "/people/cinefan/wish",
      ]);
      // Opening another tab before accepting must not restart a long sync.
      assert.deepEqual(lists(await readyTab(t, values)), []);
      const opener =
        route === "/framebound"
          ? bannerButton(page, "查看并导入")
          : page.document.querySelector(".coverage .source");
      opener.click();
      await confirmImport(t, page, values);
      assert.equal(lists(page).length, 2);
    },
  );
}

for (const [format, block] of [
  [
    "旧版重看",
    [
      "【帧藏·重看】",
      "2003-06-28｜声音：楼梯间的高跟鞋声",
      "2002-03-15",
      "【/帧藏】",
    ],
  ],
  [
    "旧版观影札记",
    [
      "【帧藏·观影札记】",
      "2003-06-28｜重看｜声音：楼梯间的高跟鞋声",
      "2002-03-15｜重看",
      "2001-02-14｜初看｜颜色：旗袍的暗红色",
      "【/帧藏】",
    ],
  ],
  [
    "简版",
    [
      "2003.06.28 重看 · 楼梯间的高跟鞋声",
      "2002.03.15 重看",
      "2001.02.14 初看 · 旗袍的暗红色",
    ],
  ],
]) {
  test(`${format}：新浏览器确认导入后恢复札记，重启仍保留记录，不保存区块外原文`, async (t) => {
    const values = new Map();
    const page = await readyTab(t, values, (path) => {
      const html = signedIn(path);
      if (!path.startsWith("/people/cinefan/collect?")) return html;
      return html.replace(
        '<span class="date">2026-01-01</span>',
        '<span class="date">2001-02-14</span>' +
          '<span class="comment">旧短评不应保存<br><br>' +
          block.join("<br>") +
          "<br>后来补充的感想</span>",
      );
    });
    await waitFor(t, () => assert.ok(bannerButton(page, "查看并导入")));
    assert.equal(values.has(personal), false);
    bannerButton(page, "查看并导入").click();
    await waitFor(t, () =>
      assert.match(
        page.document.querySelector("dialog .notice")?.textContent,
        /重看|观影札记/,
      ),
    );
    assert.doesNotMatch(
      JSON.stringify([...values]),
      /楼梯间的高跟鞋声|旗袍的暗红色|旧短评不应保存|后来补充的感想/,
    );
    await confirmImport(t, page, values);
    assert.doesNotMatch(
      JSON.stringify([...values]),
      /旧短评不应保存|后来补充的感想/,
    );
    async function openHistory({ document }) {
      Array.from(document.querySelectorAll("header nav button"))
        .find((button) => button.textContent === "观影历程")
        .click();
      await waitFor(t, () => assert.ok(document.querySelector(".watch-entry")));
      document.querySelector(".watch-entry").click();
      await waitFor(t, () =>
        assert.equal(document.querySelectorAll(".timeline li").length, 3),
      );
      assert.equal(document.querySelector("dialog h2").textContent, "花样年华");
      const [note, dateOnly, first] = document.querySelectorAll(".timeline li");
      assert.match(
        note.textContent,
        /2003\.06\.28.*第 3 次观看.*楼梯间的高跟鞋声/,
      );
      assert.match(dateOnly.textContent, /2002\.03\.15.*第 2 次观看.*写札记/);
      assert.match(first.textContent, /2001\.02\.14.*初看/);
      assert.match(
        first.textContent,
        format === "旧版重看" ? /写札记/ : /旗袍的暗红色/,
      );
      if (format === "简版") {
        first.querySelector(".entry").click();
        await waitFor(t, () =>
          assert.equal(
            document.querySelector('.types [aria-pressed="true"]')?.textContent,
            "一句话",
          ),
        );
      }
    }
    await openHistory(page);
    // The new sandbox shares only the committed storage, not the original DOM.
    const restarted = await readyTab(t, values);
    await openHistory(restarted);
    assert.deepEqual(lists(restarted), []);
  });
}

test("补完计划 opens the complete trilogy and links to either a viewing or an unseen film", async (t) => {
  const library = JSON.stringify({
    local: [
      { spine: 857, date: "2023-01-14", key: "sunrise" },
      { spine: 858, date: "2023-02-25", key: "sunset" },
      { spine: 857, date: "2024-03-23", key: "rewatch" },
    ],
    synced: [],
    wishes: [],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  for (const seen of [true, false]) {
    const { document } = await readyTab(t, values);
    // Linkedom lacks native popovers. Deliver the toggle the browser generates.
    const menu = document.querySelector('[popover][aria-label="补完计划"]');
    const event = new document.defaultView.Event("toggle");
    menu.dispatchEvent(Object.assign(event, { newState: "open" }));
    const group = () =>
      Array.from(menu.querySelectorAll("button")).find((b) =>
        b.textContent.includes("爱在三部曲"),
      );
    await waitFor(t, () => assert.ok(group()));
    group().click();
    await waitFor(t, () =>
      assert.equal(group().getAttribute("aria-expanded"), "true"),
    );
    const rows = menu.querySelectorAll(
      '[aria-label="爱在三部曲 · 全部片目"] button',
    );
    assert.equal(rows.length, 3);
    assert.match(rows[0].textContent, /爱在黎明破晓前.*已看.*2024\.03\.23/);
    assert.match(rows[1].textContent, /爱在日落黄昏时.*已看.*2023\.02\.25/);
    assert.match(rows[2].textContent, /爱在午夜希腊时.*未看/);
    rows[seen ? 0 : 2].click();
    await waitFor(t, () =>
      assert.ok(document.querySelector("dialog .journal-head")),
    );
    const dialog = document.querySelector("dialog");
    assert.equal(
      dialog.getAttribute("aria-label"),
      seen ? "爱在黎明破晓前" : "爱在午夜希腊时",
    );
    assert.match(dialog.textContent, seen ? /看过 2 次/ : /还没看过/);
    assert.equal(!!dialog.querySelector(".slip-add"), seen);
    if (seen)
      assert.match(
        dialog.querySelector('.timeline [aria-current="true"]').textContent,
        /2024\.03\.23/,
      );
    assert.equal(values.get(personal), library);
  }
});

test("BFI plans show ties and open a non-CC title from its own ranked slot", async (t) => {
  const library = JSON.stringify({
    local: [1104, 217, 484, 140, 1084, 701].map((spine) => ({
      spine,
      key: "seen" + spine,
      date: "2023-04-20",
    })),
    synced: [],
    wishes: [],
    bindings: {},
  });
  const values = new Map([
    [personal, library],
    ["afterimage.v1.catalogueSource", JSON.stringify("bfi-2022-directors")],
  ]);
  const { document } = await readyTab(t, values);
  const menu = document.querySelector('[popover][aria-label="补完计划"]');
  const event = new document.defaultView.Event("toggle");
  menu.dispatchEvent(Object.assign(event, { newState: "open" }));
  await waitFor(t, () => assert.ok(menu.querySelector(".last-group > button")));
  const group = menu.querySelector(".last-group > button");
  assert.match(group.textContent, /Top 10.*含并列.*6\s*\/\s*11/);
  group.click();
  await waitFor(t, () =>
    assert.equal(menu.querySelectorAll(".last-film").length, 11),
  );
  const rows = menu.querySelectorAll(".last-film");
  assert.match(rows[6].textContent, /迷魂记.*并列第 6 名.*未看/);
  assert.match(rows[10].textContent, /花样年华.*并列第 9 名/);
  assert.doesNotMatch(menu.textContent, /套内|#undefined/);
  assert.equal(document.querySelectorAll(".rail .slip-tab").length, 5);
  rows[6].click();
  await waitFor(t, () =>
    assert.equal(
      document.querySelector("dialog")?.getAttribute("aria-label"),
      "迷魂记",
    ),
  );
  assert.match(
    document.querySelector(".rail .current").getAttribute("aria-label"),
    /并列第 6 名 迷魂记/,
  );
  assert.equal(values.get(personal), library);
});

async function openTonight(t, data, source = "criterion") {
  const library = JSON.stringify({
    local: [],
    synced: [],
    wishes: [],
    bindings: {},
    ...data,
  });
  const values = new Map([
    [personal, library],
    ["afterimage.v1.catalogueSource", JSON.stringify(source)],
  ]);
  const page = await readyTab(t, values);
  const { document } = page;
  t.after(() => {
    assert.equal(values.get(personal), library);
    assert.deepEqual(page.navigation, []);
  });
  const dialog = () =>
    document.querySelector('dialog[aria-label="今晚看什么"]');
  const button = (text) =>
    Array.from(dialog().querySelectorAll("button")).find(
      (b) => b.textContent.trim() === text,
    );
  const title = () => dialog()?.querySelector("h2")?.textContent;
  const cover = () =>
    dialog()
      .querySelector(".screening-frame .tonight-cover .row-cover")
      ?.getAttribute("data-spine");
  const current = () =>
    document.querySelector(".rail .current").getAttribute("aria-label");
  const triggers = document.querySelectorAll(
    'header button[aria-label="今晚看什么"]',
  );
  assert.equal(triggers.length, 1);
  assert.equal(document.querySelector('header [aria-label="给我惊喜"]'), null);
  triggers[0].click();
  await waitFor(t, () => assert.ok(title()));
  assert.equal(button("全部未看").getAttribute("aria-pressed"), "true");
  assert.equal(button("不限").getAttribute("aria-pressed"), "true");
  const chooseWishes = async () => {
    button("我的想看").click();
    await waitFor(t, () =>
      assert.equal(button("我的想看").getAttribute("aria-pressed"), "true"),
    );
  };
  return { button, title, cover, current, dialog, document, chooseWishes };
}

test("今晚看什么 can reroll with just one wish, then filter to that wish and its runtime", async (t) => {
  const { button, title, cover, current, dialog, chooseWishes } =
    await openTonight(t, {
      local: [{ spine: 2, key: "seen", date: "2024-03-15" }],
      syncedWishes: [{ id: "1291557", title: "花样年华" }],
    });
  assert.match(current(), /七武士/);
  const film = () => dialog().querySelector(".screening-copy").textContent;
  const first = film();
  button("换一部").click();
  await waitFor(t, () => assert.notEqual(film(), first));
  await chooseWishes();
  assert.equal(title(), "花样年华");
  assert.equal(cover(), "0147");
  assert.ok(button("换一部").disabled);
  button("90 分钟").click();
  await waitFor(t, () => assert.equal(title(), undefined));
  assert.equal(dialog().querySelector(".row-cover"), null);
  assert.ok(!button("就看这部"));
  button("120 分钟").click();
  await waitFor(t, () => assert.equal(title(), "花样年华"));
  assert.equal(cover(), "0147");
  button("就看这部").click();
  await waitFor(t, () => assert.ok(!dialog()));
  assert.match(current(), /#0147 花样年华/);
});

test("今晚看什么 rerolls within BFI wishes and selects the displayed rank", async (t) => {
  const { button, title, cover, current, chooseWishes } = await openTonight(
    t,
    { wishes: [2, 147] },
    "bfi-2022-directors",
  );
  await chooseWishes();
  const first = title();
  const spines = { 七武士: "0002", 花样年华: "0147" };
  assert.equal(cover(), spines[first]);
  button("换一部").click();
  await waitFor(t, () => assert.ok(title() && title() !== first));
  assert.deepEqual([first, title()].sort(), ["七武士", "花样年华"]);
  assert.equal(cover(), spines[title()]);
  const expected =
    title() === "七武士" ? /并列第 14 名 七武士/ : /并列第 9 名 花样年华/;
  button("就看这部").click();
  await waitFor(t, () => assert.match(current(), expected));
});

test("今晚看什么 switches from all unseen films to the last film in a trilogy", async (t) => {
  const { button, title } = await openTonight(t, {
    local: [857, 858].map((spine) => ({
      spine,
      key: "seen" + spine,
      date: "2024-03-15",
    })),
  });
  button("补完计划").click();
  await waitFor(t, () => {
    assert.equal(button("补完计划").getAttribute("aria-pressed"), "true");
    assert.equal(title(), "爱在午夜希腊时");
  });
});

test("今晚看什么 opens the chosen unnumbered film, never the entire box", async (t) => {
  const { button, title, cover, dialog, current, document, chooseWishes } =
    await openTonight(t, {
      syncedWishes: [{ id: "1307914", title: "无间道" }],
    });
  await chooseWishes();
  assert.equal(title(), "无间道");
  assert.equal(cover(), "2002");
  button("就看这部").click();
  await waitFor(t, () => assert.ok(!dialog()));
  assert.match(current(), /无间道三部曲/);
  assert.equal(document.querySelector("dialog h2")?.textContent, "无间道");
  assert.ok(document.querySelector("dialog .program-back"));
});

test("an existing personal library only reads lists on manual sync", async (t) => {
  const library = JSON.stringify({
    local: [],
    wishes: [147],
    synced: [],
    syncedWishes: [],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  const page = await readyTab(t, values);
  assert.ok(page.requests.every(([url]) => url.startsWith("/subject/")));
  page.document.querySelector(".coverage .source").click();
  await waitFor(t, () =>
    assert.ok(page.document.querySelector("dialog .sync-box .outline")),
  );
  assert.deepEqual(lists(page), []);
  page.document.querySelector("dialog .sync-box .outline").click();
  await confirmImport(t, page, values, library);
});

test("signed-out visitors can still get a first preview after signing in", async (t) => {
  const values = new Map();
  const guest = await readyTab(
    t,
    values,
    () => '<div id="db-global-nav"><a href="/login">登录</a></div>',
  );
  await waitFor(t, () => assert.ok(bannerButton(guest, "登录与同步")));
  assert.deepEqual(
    guest.requests.filter(([url]) => !url.startsWith("/subject/")),
    [["/", "GET"]],
  );
  const page = await readyTab(t, values);
  await waitFor(t, () => assert.ok(bannerButton(page, "查看并导入")));
  assert.equal(values.has(personal), false);
});

test("an account change between preview and confirmation prevents import", async (t) => {
  const values = new Map();
  let account = "cinefan";
  const page = await readyTab(t, values, (path) =>
    signedIn(path).replace("cinefan", account),
  );
  await waitFor(t, () => assert.ok(bannerButton(page, "查看并导入")));
  bannerButton(page, "查看并导入").click();
  const { document } = page;
  await waitFor(t, () =>
    assert.ok(document.querySelector("dialog .notice .primary")),
  );
  assert.match(document.querySelector("dialog .notice").textContent, /cinefan/);
  account = "different";
  document.querySelector("dialog .notice .primary").click();
  await waitFor(t, () =>
    assert.match(
      document.querySelector('dialog [role="alert"]')?.textContent,
      /账号.*重新同步/,
    ),
  );
  assert.equal(values.has(personal), false);
  assert.equal(document.querySelector(".coverage strong").textContent, "0");
});

test("stopping the identity check suppresses this read as well as later retries", async (t) => {
  const values = new Map();
  const pending = Promise.withResolvers();
  const page = await readyTab(t, values, (path) =>
    path === "/" ? pending.promise : signedIn(path),
  );
  await waitFor(t, () => assert.ok(bannerButton(page, "停止同步")));
  bannerButton(page, "停止同步").click();
  pending.resolve(signedIn("/"));
  await waitFor(t, () =>
    assert.ok(!page.document.querySelector(".first-sync")),
  );
  const again = await readyTab(t, values);
  assert.deepEqual(lists(page), []);
  assert.ok(again.requests.every(([url]) => url.startsWith("/subject/")));
  assert.equal(values.has(personal), false);
});

for (const outcome of ["stop", "failure"]) {
  test(
    outcome + ": interrupted first read is not retried on reopening",
    async (t) => {
      const values = new Map();
      let pending;
      const page = await readyTab(t, values, (path, signal) => {
        if (!path.includes("/collect?")) return signedIn(path);
        if (outcome === "failure") return "<h1>Invalid list</h1>";
        pending = signal;
        return new Promise((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason)),
        );
      });
      if (outcome === "stop") {
        await waitFor(t, () =>
          assert.ok(pending && bannerButton(page, "停止同步")),
        );
        bannerButton(page, "停止同步").click();
        await waitFor(t, () => assert.ok(pending.aborted));
      } else await waitFor(t, () => assert.ok(bannerButton(page, "手动同步")));
      assert.deepEqual(lists(page), ["/people/cinefan/collect"]);
      assert.deepEqual(lists(await readyTab(t, values)), []);
      assert.equal(values.has(personal), false);
    },
  );
}

test("剧集书架 reads the shared archive, scopes seasons and returns to films without writes or navigation", async (t) => {
  const saved = JSON.stringify({
    local: [{ key: "film", spine: 147, date: "2019-05-08" }],
    wishes: [],
    bindings: {},
    synced: [
      { id: "2373195", title: "绝命毒师 第一季", date: "2021-05-15" },
      { id: "26302614", title: "请回答1988", date: "2020-03-03" },
    ],
    syncedWishes: [{ id: "6952149", title: "绝命毒师 第五季", date: "" }],
  });
  const source = "afterimage.v1.catalogueSource";
  const values = new Map([[personal, saved]]);
  const page = await readyTab(t, values);
  const find = (selector) => page.document.querySelector(selector);
  const open = (label) =>
    Array.from(page.document.querySelectorAll(".collection-menu button"))
      .find((b) => b.textContent.startsWith(label))
      .click();
  const click = (label) =>
    Array.from(page.document.querySelectorAll(".series-page button"))
      .find((b) => b.textContent.trim() === label)
      .click();
  open("SERIES");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "The Wire"),
  );
  click("IMDb 250");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Breaking Bad"),
  );
  assert.equal(values.get(source), JSON.stringify("series"));
  assert.equal(
    find(".tv-volumes [aria-pressed=true]").getAttribute("aria-label"),
    "S02 · 暂无记录",
  );
  assert.equal(
    find(".tv-volumes .watched").getAttribute("aria-label"),
    "S01 · 已看 2021.05.15",
  );
  click("滚石 #1 S05E14");
  await waitFor(t, () => assert.match(find(".tv-status").textContent, /想看/));
  assert.match(find(".tv-actions a").href, /6952149/);
  click("追剧历程");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-entry").length, 2),
  );
  page.document.querySelectorAll(".tv-entry")[1].click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "请回答1988"),
  );
  assert.match(find(".tv-status").textContent, /2020.03.03/);
  click("补完计划");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-card").length, 1),
  );
  assert.equal(find(".tv-card strong").textContent, "绝命毒师");
  open("CRITERION");
  await waitFor(t, () => assert.ok(find(".rail .current")));
  assert.equal(values.get(source), JSON.stringify("criterion"));
  assert.equal(values.get(personal), saved);
  assert.deepEqual(page.pageStorage, []);
  assert.deepEqual(page.navigation, []);
});

async function tvTab(t, values, reply, preferred) {
  const state =
    values ??
    new Map([
      [
        personal,
        JSON.stringify({
          local: [],
          wishes: [],
          bindings: {},
          synced: [],
          syncedWishes: [],
        }),
      ],
      ["afterimage.v1.catalogueSource", JSON.stringify("series")],
    ]);
  if (preferred)
    state.set("afterimage.v1.seriesList", JSON.stringify(preferred));
  const page = await readyTab(t, state, reply);
  const find = (selector) => page.document.querySelector(selector);
  const click = (text) =>
    Array.from(page.document.querySelectorAll("button"))
      .find((b) => b.textContent.trim() === text)
      .click();
  const event = (type) =>
    new page.document.defaultView.Event(type, {
      bubbles: true,
      cancelable: true,
    });
  function type(selector, text) {
    const el = find(selector);
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(el),
      "value",
    ).set.call(el, text);
    el.dispatchEvent(event("input"));
  }
  await waitFor(t, () => assert.ok(find(".tv-feature")));
  return {
    find,
    click,
    type,
    page,
    values: state,
    saved: () => JSON.parse(state.get(personal)),
    save: () => find(".tv-diary form").dispatchEvent(event("submit")),
  };
}

test("SERIES keeps the edited season in view, guards drafts, and restores rewatches after reopening", async (t) => {
  const { find, click, type, page, values, saved, save } = await tvTab(
    t,
    undefined,
    undefined,
    "imdb",
  );
  click("本机补记");
  await waitFor(t, () => assert.ok(find(".tv-diary textarea")));
  type(".tv-diary textarea", "再看沙漠");
  click("取消");
  await waitFor(t, () =>
    assert.match(find("dialog")?.textContent ?? "", /继续编辑/),
  );
  click("继续编辑");
  await waitFor(t, () =>
    assert.equal(find(".tv-diary textarea")?.value, "再看沙漠"),
  );
  save();
  await waitFor(t, () =>
    assert.match(find(".tv-visit")?.textContent ?? "", /再看沙漠/),
  );
  assert.equal(saved().seriesNotes["tv1396:1"].note, "再看沙漠");
  assert.equal(find(".tv-actions a").href, origin + "/subject/2373195/");
  click("追加重看");
  await waitFor(t, () => assert.ok(find(".tv-diary textarea")));
  type(".tv-diary textarea", "同日重温");
  save();
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-visit").length, 2),
  );
  assert.equal(saved().seriesRewatches["tv1396:1"][0].note, "同日重温");
  assert.deepEqual(page.requests, []);
  const reopened = await tvTab(t, values);
  reopened.click("追剧历程");
  await waitFor(t, () =>
    assert.match(reopened.find(".tv-entry")?.textContent ?? "", /同日重温/),
  );
  reopened.type(".tv-journal input", "沙漠");
  await waitFor(t, () =>
    assert.equal(
      reopened.page.document.querySelectorAll(".tv-entry").length,
      1,
    ),
  );
  reopened.find(".tv-entry").click();
  await waitFor(t, () =>
    assert.match(reopened.find(".tv-actions a")?.href ?? "", /2373195/),
  );
  reopened.click("追剧历程");
  await waitFor(t, () =>
    assert.equal(reopened.find(".tv-journal input")?.value, "沙漠"),
  );
  reopened.find(".tv-read-entry").click();
  await waitFor(t, () =>
    assert.match(
      reopened.find('.tv-visit[aria-current="true"]')?.textContent ?? "",
      /初看.*再看沙漠/,
    ),
  );
  assert.equal(reopened.page.document.querySelectorAll(".tv-visit").length, 2);
  assert.equal(
    reopened.page.document.querySelectorAll('.tv-visit[aria-current="true"]')
      .length,
    1,
  );
  assert.deepEqual(reopened.page.navigation, []);
});

test("SERIES title treatments keep the readable title when images fail, and use season-specific artwork", async (t) => {
  const { find, page, click, type } = await tvTab(t);
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "请回答1988");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "请回答1988"),
  );
  const mark = find(".tv-feature h1 img");
  assert.match(
    mark?.src ?? "",
    /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[a-zA-Z0-9]+\.png$/,
  );
  assert.equal(mark.getAttribute("alt"), "");
  mark.dispatchEvent(new page.document.defaultView.Event("error"));
  await waitFor(t, () =>
    assert.match(
      find(".tv-feature h1 img")?.src ?? "",
      /media\.themoviedb\.org/,
    ),
  );
  find(".tv-feature h1 img").dispatchEvent(
    new page.document.defaultView.Event("error"),
  );
  await waitFor(t, () => assert.ok(!find(".tv-feature h1 img")));
  assert.equal(find(".tv-feature h1").textContent, "请回答1988");
  type(".tv-find input", "伦敦生活");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Fleabag"),
  );
  find(".tv-volumes button:nth-child(2)").click();
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /S02/),
  );
  click("本机补记");
  await waitFor(t, () => assert.ok(find(".tv-diary .tv-cover img")?.src));
  const get = () => find(".tv-diary .tv-cover img");
  const first = get().src;
  assert.match(first, /tvmaze|tmdb|doubanio/);
  get().dispatchEvent(new page.document.defaultView.Event("error"));
  await waitFor(t, () => assert.ok(get() && get().src !== first));
  assert.match(get().src, /vFn0nLPcIggPH5LTWWaJ2hcsGlc/);
});

test("SERIES edition search updates the year, artwork, subject, player and ranked shortcuts together", async (t) => {
  const { page, find, type, click } = await tvTab(t);
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "是，首相");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Yes, Prime Minister"),
  );
  assert.match(find(".tv-meta").textContent, /1986/);
  assert.match(find(".tv-second").textContent, /^是，首相$/);
  assert.match(find(".tv-card strong").textContent, /^是，首相$/);
  assert.match(find(".tv-actions a").href, /1441948/);
  assert.match(find(".tv-actions .player-open").href, /12597/);
  await waitFor(t, () =>
    assert.match(
      find(".tv-card .tv-cover img")?.src ?? "",
      /2187836471|62iJZnzgtC3mCUsAnR1u4VnvmRR/,
    ),
  );
  click("IMDb #164 是，大臣");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Yes Minister"),
  );
  assert.match(find(".tv-meta").textContent, /1980/);
  assert.match(find(".tv-actions a").href, /4937405/);
  assert.match(find(".tv-actions .player-open").href, /4549/);
  assert.deepEqual(page.navigation, []);
});

test("SERIES episode progress resumes on the right episode, autocompletes nothing and clears only after saving the last visit", async (t) => {
  const { page, find, click, values, saved, type, save } = await tvTab(
    t,
    undefined,
    undefined,
    "imdb",
  );
  click("记进度");
  await waitFor(t, () => assert.ok(find("dialog input[type=number]")));
  type("dialog input[type=number]", "4");
  find("dialog form").dispatchEvent(
    new page.document.defaultView.Event("submit", {
      bubbles: true,
      cancelable: true,
    }),
  );
  await waitFor(t, () =>
    assert.equal(saved().seriesProgress?.["tv1396:1"]?.episode, 4),
  );
  assert.equal(saved().synced.length, 0);
  assert.match(find(".tv-status").textContent, /看到 4.*7 集/);
  assert.match(find(".player-open").href, /traktSeason=1&traktEpisode=5/);
  click("补完计划");
  await waitFor(t, () =>
    assert.match(find(".tv-plan-line")?.textContent ?? "", /S01.*第 5 集/),
  );
  const reopened = await tvTab(t, values);
  await waitFor(t, () =>
    assert.match(reopened.find(".tv-status")?.textContent ?? "", /看到 4/),
  );
  find(".tv-status button").click();
  await waitFor(t, () => assert.ok(find("dialog form")));
  click("已看完，补记日期");
  await waitFor(t, () => assert.ok(find(".tv-diary textarea")));
  assert.equal(saved().seriesProgress["tv1396:1"].episode, 4);
  save();
  await waitFor(t, () => assert.ok(saved().seriesNotes?.["tv1396:1"]));
  assert.deepEqual(saved().seriesProgress, {});
  assert.deepEqual(page.requests, []);
});

test("SERIES public review previews the exact season, keeps the original and requires separate broadcast-free confirmation", async (t) => {
  const diary = await reviewDiary(t, false, "最初的短评", null, true);
  const { page, find, values, writes } = diary;
  const click = (text) =>
    Array.from(page.document.querySelectorAll("button"))
      .find((b) => b.textContent.trim() === text)
      .click();
  find(".tv-volumes .watched").click();
  await waitFor(t, () =>
    assert.equal(find(".tv-actions a")?.href, origin + "/subject/2373195/"),
  );
  click("本季札记");
  await waitFor(t, () => assert.ok(find(".tv-visit")));
  click("追加重看");
  await waitFor(t, () => assert.ok(find(".tv-diary textarea")));
  const text = find(".tv-diary textarea");
  const ev = (type) =>
    new page.document.defaultView.Event(type, {
      bubbles: true,
      cancelable: true,
    });
  Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(text),
    "value",
  ).set.call(text, "落日");
  text.dispatchEvent(ev("input"));
  find(".tv-diary form").dispatchEvent(ev("submit"));
  await waitFor(t, () => assert.ok(find(".tv-diary [role=status]")));
  const record = JSON.parse(values.get(personal)).seriesRewatches[
    "tv1396:1"
  ][0];
  assert.equal(record.note, "落日");
  assert.deepEqual(writes, []);
  click("预览豆瓣短评");
  await waitFor(t, () => assert.ok(find(".review-preview")));
  const expected =
    "最初的短评\n\n" + record.date.replaceAll("-", ".") + " 重看 · 落日";
  assert.equal(find(".review-preview").textContent, expected);
  assert.equal(find(".review-panel h2").textContent, "绝命毒师 · S01");
  await confirmPublicReview(t, diary, expected);
  assert.equal(
    page.requests.filter(
      ([path, method]) =>
        method === "POST" && path === "/j/subject/2373195/interest",
    ).length,
    1,
  );
});

test("SERIES verifies suggestions without guessing, moves to the right season and supports title submission", async (t) => {
  const original = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      {
        id: "98765433",
        title: "绝命毒师 第三季",
        year: 2010,
        date: "2022-01-07",
      },
      {
        id: "98765435",
        title: "绝命毒师 第五季",
        year: 2012,
        date: "2022-02-05",
      },
    ],
    syncedWishes: [],
  };
  const values = new Map([
    [personal, JSON.stringify(original)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { find, type, click, page, saved } = await tvTab(
    t,
    values,
    undefined,
    "imdb",
  );
  find(".tv-review-queue").click();
  await waitFor(t, () =>
    assert.match(find(".tv-season-title").textContent, /S03/),
  );
  assert.ok(!find(".tv-volumes .watched"));
  assert.match(find(".tv-review-seasons")?.textContent ?? "", /S03.*S05/);
  find(".tv-bind").click();
  await waitFor(t, () => assert.ok(find(".tv-match input")));
  assert.match(
    find(".tv-candidates button:disabled")?.textContent ?? "",
    /S05/,
  );
  type(".tv-match input", "绝命毒师 第三季");
  find(".tv-match form").dispatchEvent(
    new page.document.defaultView.Event("submit", {
      bubbles: true,
      cancelable: true,
    }),
  );
  await waitFor(t, () =>
    assert.match(find(".tv-proof")?.textContent ?? "", /98765433/),
  );
  assert.deepEqual(saved(), original);
  click("确认关联");
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /S05/),
  );
  assert.equal(saved().seriesBindings["tv1396:5"], undefined);
  find(".tv-bind").click();
  await waitFor(t, () => assert.ok(find(".tv-candidates button")));
  find(".tv-candidates button").click();
  await waitFor(t, () =>
    assert.match(find(".tv-proof")?.textContent ?? "", /98765435/),
  );
  click("确认关联");
  await waitFor(t, () =>
    assert.match(find(".tv-blank")?.textContent ?? "", /已核对所有匹配建议/),
  );
  assert.equal(saved().seriesBindings["tv1396:3"], "98765433");
  click("返回书架");
  await waitFor(t, () =>
    assert.match(
      find(".tv-volumes .watched")?.getAttribute("aria-label") ?? "",
      /S03/,
    ),
  );
  assert.deepEqual(page.requests, []);
});

test("SERIES imports short reviews into the exact season, preserves adjacent episode progress and reopens without duplicate entries", async (t) => {
  const original = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [],
    syncedWishes: [],
    seriesProgress: {
      "tv1396:1": { episode: 4, updated: 1 },
      "tv1396:2": { episode: 2, updated: 2 },
    },
  };
  const values = new Map([
    [personal, JSON.stringify(original)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const reply = (path) =>
    signedIn(path)
      .replace("1291557", "2373195")
      .replace("花样年华", "绝命毒师 第一季")
      .replace("1295399", "6952149")
      .replace("七武士", "绝命毒师 第五季")
      .replace(
        /(<span class="date">.*?<\/span>)/,
        path.includes("/collect?")
          ? '$1<span class="comment">其他内容不入库<br>2024.11.02 重看 · 沙漠里的声音<br>2022.08.09 初看 · 绿色帐篷</span>'
          : "$1",
      );
  for (let i = 0; i < 2; i++) {
    const { find, click, page, saved } = await tvTab(t, values, reply, "imdb");
    const before = values.get(personal);
    find('button[aria-label="同步豆瓣"]').click();
    await waitFor(t, () => assert.ok(find("dialog .sync-box button")));
    click("同步「看过」和「想看」");
    await waitFor(t, () =>
      assert.match(
        find("dialog .notice")?.textContent ?? "",
        /「看过」1 条，匹配 1 条.*覆盖 1 部剧.*「想看」1 条，匹配 1 条.*1 条初看记录、1 次重看/,
      ),
    );
    assert.equal(values.get(personal), before);
    click("确认导入");
    await waitFor(t, () => assert.ok(!find("dialog .notice")));
    assert.equal(saved().synced[0].id, "2373195");
    assert.deepEqual(saved().seriesProgress, {
      "tv1396:2": { episode: 2, updated: 2 },
    });
    assert.doesNotMatch(values.get(personal), /其他内容不入库/);
    assert.equal(lists(page).length, 2);
  }
  const reopened = await tvTab(t, values, reply);
  assert.match(reopened.find(".tv-status").textContent, /看到 2/);
  reopened.click("追剧历程");
  await waitFor(t, () =>
    assert.equal(
      reopened.page.document.querySelectorAll(".tv-entry").length,
      2,
    ),
  );
  assert.match(
    reopened.find(".tv-journal").textContent,
    /2024.11.02.*S01.*沙漠里的声音.*2022.08.09.*S01.*绿色帐篷/,
  );
  assert.deepEqual(reopened.page.requests, []);
});

test("SERIES can verify, detach, restore or correct a subject without navigating or writing to Douban", async (t) => {
  const saved = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [{ id: "98765432", title: "绝命毒师 第一季", date: "2024-08-17" }],
    syncedWishes: [],
  };
  const values = new Map([
    [personal, JSON.stringify(saved)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const tv = await tvTab(t, values, undefined, "imdb");
  const { find, click, page } = tv;
  const open = async () => {
    find(".tv-bind").click();
    await waitFor(t, () => assert.ok(find(".tv-match")));
  };
  await open();
  find(".tv-candidates button").click();
  await waitFor(t, () =>
    assert.match(find(".tv-proof")?.textContent ?? "", /98765432/),
  );
  assert.deepEqual(tv.saved(), saved);
  click("确认关联");
  await waitFor(t, () =>
    assert.match(find(".tv-status")?.textContent ?? "", /2024.08.17/),
  );
  assert.match(find(".tv-actions a").href, /98765432/);
  await open();
  click("解除关联");
  await waitFor(t, () => assert.ok(find(".tv-proof")));
  click("确认解除");
  await waitFor(t, () =>
    assert.match(find(".tv-status")?.textContent ?? "", /待核对/),
  );
  await open();
  click("恢复默认");
  await waitFor(t, () =>
    assert.match(find(".tv-proof")?.textContent ?? "", /2373195/),
  );
  click("恢复默认");
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /2373195/),
  );
  assert.deepEqual(tv.saved().seriesBindings, {});
  assert.deepEqual(page.requests, []);
  assert.deepEqual(page.navigation, []);
});

test("我的收藏从豆瓣原始条目出发：电影、剧集、未入榜和缺日期的想看都能找到", async (t) => {
  const saved = JSON.stringify({
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      { id: "1291557", title: "花样年华", date: "2024-06-07" },
      { id: "2373195", title: "绝命毒师 第一季", date: "2024-06-08" },
      { id: "99880101", title: "小城未眠", date: "2024-06-09" },
    ],
    syncedWishes: [{ id: "99880102", title: "另一部小城未眠", date: "" }],
  });
  const values = new Map([[personal, saved]]);
  const page = await readyTab(t, values);
  const { document } = page;
  const enter = [...document.querySelectorAll("header nav button")].find(
    (b) => b.textContent === "我的收藏",
  );
  assert.ok(enter, "电影顶栏应该能直接进入我的收藏");
  enter.click();
  await waitFor(t, () =>
    assert.ok(document.querySelector('[aria-label="我的收藏"]')),
  );
  const rows = [
    ...document.querySelectorAll(
      '[aria-label="我的收藏"] [aria-haspopup="dialog"]',
    ),
  ];
  assert.deepEqual(
    rows.map((b) => b.querySelector("strong")?.textContent),
    ["小城未眠", "绝命毒师 第一季", "花样年华", "另一部小城未眠"],
  );
  assert.match(rows.at(-1).textContent, /想看.*日期未知/);
  assert.equal(values.get(personal), saved);
  assert.deepEqual(lists(page), []);
});

test("我的收藏 is shared by SERIES: unlisted detail, media filters, notes, reset and return", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      { id: "1291557", title: "花样年华", date: "2020-01-01" },
      { id: "2373195", title: "绝命毒师 第一季", date: "2025-08-18" },
      {
        id: "90050101",
        title: "长夜 第二季",
        aliases: ["A Long Night"],
        date: "2024-01-03",
        firstNote: { date: "2024-01-02", note: "山间的雪" },
        rewatches: [{ date: "2025-09-10", note: "另一场雪" }],
        myRating: 5,
      },
    ],
    syncedWishes: [{ id: "90050102", title: "新片", date: "" }],
  };
  const saved = JSON.stringify(data);
  const values = new Map([
    [personal, saved],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { find, click, type, page } = await tvTab(t, values);
  const buttons = () => [
    ...page.document.querySelectorAll(
      '[aria-label="我的收藏"] [aria-haspopup="dialog"] strong',
    ),
  ];
  click("我的收藏");
  await waitFor(t, () => assert.equal(buttons().length, 4));
  click("剧集");
  await waitFor(t, () => assert.equal(buttons().length, 2));
  click("未入榜");
  await waitFor(t, () => assert.equal(buttons().length, 1));
  type('[aria-label="搜索我的收藏"]', "另一场雪");
  await waitFor(t, () =>
    assert.equal(buttons()[0]?.textContent, "长夜 第二季"),
  );
  buttons()[0].closest("button").click();
  await waitFor(t, () => assert.ok(find('dialog[aria-label="长夜 第二季"]')));
  assert.match(
    find("dialog").textContent,
    /2025\.09\.10.*另一场雪.*2024\.01\.02.*山间的雪/s,
  );
  assert.match(find("dialog").textContent, /5.*星/);
  assert.equal(
    find("dialog a").href,
    "https://movie.douban.com/subject/90050101/",
  );
  find('dialog [aria-label="关闭"]').click();
  await waitFor(t, () => assert.ok(!find("dialog")));
  assert.equal(buttons().length, 1);
  type('[aria-label="搜索我的收藏"]', "不存在");
  await waitFor(t, () => assert.equal(buttons().length, 0));
  click("清除筛选");
  await waitFor(t, () => assert.equal(buttons().length, 4));
  click("返回片单");
  await waitFor(t, () => assert.ok(find(".tv-feature")));
  assert.deepEqual(page.requests, []);
  assert.equal(values.get(personal), saved);
});

test("我的收藏 goes to the exact season or film rank, then restores its search without modifying records", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      { id: "1291557", title: "花样年华", date: "2010-05-19" },
      { id: "6952149", title: "绝命毒师 第五季", date: "2024-09-21" },
      { id: "1307914", title: "无间道", date: "2017-05-08" },
    ],
  };
  const saved = JSON.stringify(data);
  const state = new Map([
    [personal, saved],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { find, click, type, page } = await tvTab(t, state);
  const search = '[aria-label="搜索我的收藏"]';
  const go = async (title, label) => {
    click("我的收藏");
    await waitFor(t, () => assert.ok(find(search)));
    type(search, title);
    await waitFor(t, () =>
      assert.equal(find(".archive-card strong")?.textContent, title),
    );
    page.scrollTo(0, 655);
    find(".archive-card").click();
    await waitFor(t, () => assert.ok(find("dialog")));
    click(label);
  };
  await go("绝命毒师 第五季", "滚石 #1 S05E14");
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /6952149/),
  );
  assert.equal(
    find('[aria-label="选择剧单"]')?.value ?? find(".tv-select select")?.value,
    "rs",
  );
  click("我的收藏");
  await waitFor(t, () => assert.equal(find(search)?.value, "绝命毒师 第五季"));
  assert.equal(page.scrolls.at(-1)?.[0]?.top, 655);
  click("返回片单");
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /6952149/),
  );
  await go("花样年华", "BFI 导演 #9");
  await waitFor(t, () =>
    assert.match(
      find(".rail .current")?.getAttribute("aria-label") ?? "",
      /花样年华/,
    ),
  );
  assert.equal(
    state.get("afterimage.v1.catalogueSource"),
    JSON.stringify("bfi-2022-directors"),
  );
  await go("无间道", "CC 套装 #1159");
  await waitFor(t, () =>
    assert.equal(find("dialog h2")?.textContent, "无间道"),
  );
  assert.equal(
    state.get("afterimage.v1.catalogueSource"),
    JSON.stringify("criterion"),
  );
  assert.equal(state.get(personal), saved);
  assert.deepEqual(page.navigation, []);
});

test("我的收藏 offers local type corrections without changing Douban, ratings, filters or the original sync", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    account: "cinefan",
    synced: [
      { id: "99900001", title: "榜外之作", date: "2025-02-03", myRating: 3 },
    ],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { find, click, page, saved } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  click("待识别");
  find(".archive-card").click();
  await waitFor(t, () => assert.ok(find("dialog")));
  const mark = find('dialog [aria-label="设为电影"]');
  assert.ok(mark);
  mark.click();
  await waitFor(t, () =>
    assert.equal(saved().subjectTypes?.["99900001"], "film"),
  );
  assert.ok(
    find("dialog"),
    "stay on the detail even if the current filter no longer matches",
  );
  find('dialog [aria-label="关闭"]').click();
  await waitFor(t, () => assert.ok(!find(".archive-card")));
  click("电影");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  find(".archive-card").click();
  await waitFor(t, () => assert.ok(find('dialog [aria-label="恢复自动识别"]')));
  find('dialog [aria-label="恢复自动识别"]').click();
  await waitFor(t, () => assert.ok(!saved().subjectTypes?.["99900001"]));
  assert.deepEqual(saved().synced, data.synced);
  assert.deepEqual(page.requests, []);
});

test("我的收藏 pages through a large collection; search and controls still cover the full archive", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [],
    syncedWishes: Array.from({ length: 211 }, (_, i) => ({
      id: String(90070001 + i),
      title: "待看作品 " + (i + 1),
      date: "2026-01-03",
    })),
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { find, click, type, page } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  const cards = () =>
    [...page.document.querySelectorAll(".archive-card strong")].map(
      (s) => s.textContent,
    );
  assert.ok(cards().length < 100);
  const all = new Set(cards());
  while (
    find('[aria-label="下一页收藏"]') &&
    !find('[aria-label="下一页收藏"]').disabled
  ) {
    const before = cards()[0];
    find('[aria-label="下一页收藏"]').click();
    await waitFor(t, () => assert.notEqual(cards()[0], before));
    for (const name of cards()) all.add(name);
    assert.ok(all.size <= 211);
  }
  assert.equal(all.size, 211);
  type('[aria-label="搜索我的收藏"]', "90070001");
  await waitFor(t, () => assert.deepEqual(cards(), ["待看作品 1"]));
  click("清除筛选");
  await waitFor(t, () => assert.ok(cards().length > 1));
  type('[aria-label="搜索我的收藏"]', "90070211");
  await waitFor(t, () => assert.deepEqual(cards(), ["待看作品 211"]));
  click("看过");
  await waitFor(t, () => assert.equal(cards().length, 0));
  click("想看");
  await waitFor(t, () => assert.equal(cards().length, 1));
  assert.ok(find('[aria-label="记录年份"]'));
  assert.ok(find('[aria-label="记录月份"]'));
  assert.ok(find('[aria-label="收藏排序"]'));
  assert.deepEqual(page.requests, []);
});

test("我的收藏 year strip has unique yearly counts, filters without losing rewatches and restores all years", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      {
        id: "85000005",
        title: "小城",
        date: "2017-03-08",
        rewatches: [{ date: "2026-01-05" }, { date: "2026-01-09" }],
      },
    ],
    syncedWishes: [{ id: "85000006", title: "明天", date: "2026-03-09" }],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, page } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  const old = find('button[aria-label="2017 年 · 1 条"]');
  assert.ok(old);
  assert.ok(find('button[aria-label="2026 年 · 2 条"]'));
  old.click();
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".archive-card").length, 1),
  );
  assert.match(find(".archive-card").textContent, /2017\.03\.08/);
  old.click();
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".archive-card").length, 2),
  );
  assert.ok(find('[aria-label="我的收藏"] [role="status"]'));
  click("想看");
  await waitFor(t, () =>
    assert.ok(find('button[aria-label="2026 年 · 1 条"]')),
  );
  assert.ok(find('button[aria-label="2017 年 · 0 条"]'));
  assert.equal(find('button[aria-label="2017 年 · 0 条"]').disabled, true);
  click("全部状态");
  await waitFor(t, () =>
    assert.equal(find('button[aria-label="2017 年 · 1 条"]')?.disabled, false),
  );
});

test("我的收藏 uses safe artwork for unlisted titles, shows progress and counts distinct records", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      {
        id: "80000005",
        title: "此时此地",
        date: "2026-01-15",
        poster: "9/23232422",
      },
      {
        id: "80000006",
        title: "未收录作品",
        date: "2026-01-14",
        poster: "https://example.invalid/not-a-poster",
      },
    ],
    seriesProgress: {
      "tv1396:2": { episode: 3, updated: new Date(2025, 2, 1).getTime() },
    },
    syncedWishes: [{ id: "1291557", title: "花样年华", date: "2024-01-02" }],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, page } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  const posters = [...page.document.querySelectorAll(".archive-card")];
  await waitFor(t, () =>
    assert.match(
      posters[0].querySelector("img")?.getAttribute("src") ?? "",
      /^https:\/\/img9\.doubanio\.com\/view\/photo\/s_ratio_poster\/public\/p23232422\.webp$/,
    ),
  );
  posters[0]
    .querySelector("img")
    .dispatchEvent(new page.document.defaultView.Event("error"));
  await waitFor(t, () =>
    assert.match(
      posters[0].querySelector("img")?.src ?? "",
      /s_ratio_poster\/public\/p23232422\.jpg$/,
    ),
  );
  assert.ok(!posters[1].querySelector("img"));
  assert.match(posters[2].textContent, /在追.*第 3 集/);
  assert.ok(posters[3].querySelector("img"));
  assert.equal(
    find(".archive-grid").innerHTML.includes("example.invalid"),
    false,
  );
  assert.match(
    find(".archive-summary").textContent,
    /4 条.*看过 2.*想看 1.*在追 1/s,
  );
  assert.match(find(".archive-summary").textContent, /豆瓣.*3 条/s);
  assert.deepEqual(page.requests, []);
});

test("我的收藏 offers a neutral combined sync summary and keeps an existing collection during preview", async (t) => {
  const data = {
    local: [],
    wishes: [],
    bindings: {},
    account: "cinefan",
    synced: [
      { id: "90091119", title: "城南", date: "2024-05-06" },
      { id: "2373195", title: "绝命毒师 第一季", date: "2023-04-02" },
    ],
    syncedWishes: [{ id: "90091120", title: "城北", date: "" }],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, page } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive-card")));
  const sync = find('header [aria-label="同步豆瓣"]');
  assert.ok(sync);
  sync.click();
  await waitFor(t, () => assert.ok(find("dialog .sync-overview")));
  assert.match(
    find("dialog .sync-overview").textContent,
    /看过.*2 条.*想看.*1 条/s,
  );
  assert.match(find("dialog").textContent, /未入榜/);
  assert.doesNotMatch(find("dialog").textContent, /剧集书架|SPINE|CRITERION/);
  assert.deepEqual(lists(page), []);
  assert.equal(state.get(personal), JSON.stringify(data));
});

test("我的收藏 first visit keeps an empty library helpful, then confirms the full Douban snapshot in place", async (t) => {
  const state = new Map([
    [
      personal,
      JSON.stringify({ local: [], wishes: [], synced: [], bindings: {} }),
    ],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, page } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive")));
  assert.match(find(".archive").textContent, /还没有收藏/);
  find('header [aria-label="同步豆瓣"]').click();
  await waitFor(t, () => assert.ok(find("dialog .sync-box .outline")));
  find("dialog .sync-box .outline").click();
  await waitFor(t, () => assert.ok(find("dialog .notice .primary")));
  assert.match(
    find("dialog .notice").textContent,
    /「看过」1 条.*「想看」1 条.*未入榜/,
  );
  assert.deepEqual(JSON.parse(state.get(personal)).synced, []);
  find("dialog .notice .primary").click();
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".archive-card").length, 2),
  );
  assert.match(find(".archive-summary").textContent, /豆瓣同步 2 条/);
  assert.deepEqual(lists(page), [
    "/people/cinefan/collect",
    "/people/cinefan/wish",
  ]);
});

test("我的收藏 shows exact sync changes and keeps a local diary and source snapshot until confirmation", async (t) => {
  const data = {
    account: "cinefan",
    local: [
      { key: "memory", spine: 147, date: "2019-01-01", note: "那年夏天" },
    ],
    wishes: [2],
    bindings: {},
    synced: [{ id: "1291557", title: "花样年华", date: "2026-01-01" }],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, saved } = await tvTab(t, state);
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive")));
  find('header [aria-label="同步豆瓣"]').click();
  await waitFor(t, () => assert.ok(find("dialog .sync-box .outline")));
  find("dialog .sync-box .outline").click();
  await waitFor(t, () => assert.ok(find("dialog .notice .primary")));
  const preview = find("dialog .notice").textContent;
  assert.match(preview, /看过新增 0 条、减少 0 条.*想看新增 1 条、减少 0 条/);
  assert.match(preview, /1 条与本机想看编号一致/);
  assert.deepEqual(saved(), data);
  find("dialog .notice .primary").click();
  await waitFor(t, () => assert.equal(saved().syncedWishes?.length, 1));
  assert.deepEqual(saved().local, data.local);
});

test("我的收藏 explains unmatched local wishes before import, preserves their source after confirmation", async (t) => {
  const data = {
    account: "cinefan",
    local: [],
    wishes: [147],
    bindings: {},
    synced: [],
    syncedWishes: [
      { id: "89000011", title: "已从豆瓣移出", date: "2022-05-02" },
    ],
  };
  const state = new Map([
    [personal, JSON.stringify(data)],
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
  ]);
  const { click, find, saved, page } = await tvTab(t, state, (path) =>
    signedIn(path)
      .replace("1291557", "89111019")
      .replace("花样年华", "另一部作品"),
  );
  click("我的收藏");
  await waitFor(t, () => assert.ok(find(".archive")));
  find('header [aria-label="同步豆瓣"]').click();
  await waitFor(t, () => assert.ok(find("dialog .sync-box .outline")));
  find("dialog .sync-box .outline").click();
  await waitFor(t, () => assert.ok(find("dialog .notice .primary")));
  const list = find("dialog .notice details");
  assert.ok(list, "确认导入前可展开核对具体编号");
  assert.match(list.textContent, /新增想看.*七武士.*1295399/s);
  assert.match(list.textContent, /移出想看.*已从豆瓣移出.*89000011/s);
  assert.match(list.textContent, /保留本机想看.*花样年华.*1291557/s);
  assert.deepEqual(saved(), data);
  find("dialog .notice .primary").click();
  await waitFor(t, () => assert.equal(saved().syncedWishes[0].id, "1295399"));
  assert.deepEqual(saved().wishes, [147]);
  assert.match(
    find(".archive-summary").textContent,
    /豆瓣同步 2 条.*仅本机 1 条/s,
  );
  const local = [...page.document.querySelectorAll(".archive-card")].find((r) =>
    r.textContent.includes("花样年华"),
  );
  assert.match(local.textContent, /仅本机/);
  local.click();
  await waitFor(t, () =>
    assert.match(find(".archive-detail")?.textContent ?? "", /仅本机/),
  );
  assert.ok(page.requests.every(([, method]) => method === "GET"));
});

test("SERIES 首次打开从 BBC 原榜第一名开始，直接切换 WGA 后显示对应原榜与第一名", async (t) => {
  const { find, click, page, values } = await tvTab(t);
  const before = values.get(personal);
  assert.equal(find(".tv-feature h1").textContent, "The Wire");
  assert.equal(find(".tv-card strong").textContent, "火线");
  assert.equal(find(".tv-card b").textContent, "#1");
  assert.match(find(".tv-info a").href, /bbc\.com\/culture/);
  assert.match(find(".tv-info a").textContent, /BBC Culture.*21 世纪.*2021/);
  click("WGA 101");
  await waitFor(t, () =>
    assert.equal(find(".tv-card strong")?.textContent, "黑道家族"),
  );
  assert.equal(find(".tv-badges [aria-pressed=true]").textContent, "WGA #1");
  assert.match(find(".tv-info a").href, /wga\.org/);
  assert.equal(values.get(personal), before);
  assert.deepEqual(page.navigation, []);
});

test("SERIES 榜内检索保留并列名次，筛选不改整榜已看分母，单集只对照对应季", async (t) => {
  const { find, click, page, type } = await tvTab(
    t,
    new Map([
      ["afterimage.v1.catalogueSource", JSON.stringify("series")],
      [
        personal,
        JSON.stringify({
          local: [],
          wishes: [],
          bindings: {},
          syncedWishes: [],
          synced: [
            { id: "2373195", title: "绝命毒师 第一季", date: "2022-08-11" },
          ],
        }),
      ],
    ]),
  );
  const status = () => find(".tv-info [role=status]").textContent;
  assert.match(status(), /看过 1 \/ 100/);
  find('[aria-label="在目录搜索"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "#36");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-card").length, 2),
  );
  assert.deepEqual(
    Array.from(
      page.document.querySelectorAll(".tv-card b"),
      (b) => b.textContent,
    ),
    ["#36", "#36"],
  );
  assert.match(status(), /看过 1 \/ 100.*筛出 2 项/);
  click("滚石单集");
  await waitFor(t, () => assert.match(status(), /对应季看过 0 \/ 100/));
  assert.match(find(".tv-season-title").textContent, /S05E14/);
  assert.equal(find(".tv-find input"), null);
});

test("SERIES 奖项按届次定位：百想可单独看获奖剧且仍能选进度，转到学院赏不带入筛选", async (t) => {
  const { find, click, page, type } = await tvTab(t);
  click("百想艺术大赏");
  await waitFor(t, () =>
    assert.match(find(".tv-card b")?.textContent ?? "", /第 62 届.*获奖/),
  );
  assert.match(find(".tv-card small").textContent, /2026/);
  assert.match(find(".tv-info a").textContent, /最佳电视剧.*2005–2026/);
  assert.match(find(".tv-tab-result")?.textContent ?? "", /只看获奖/);
  click("只看获奖");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-card").length, 22),
  );
  assert.ok(find('[aria-label="观看进度"]'));
  assert.doesNotMatch(find(".tv-grid").textContent, /提名/);
  assert.match(
    find(".tv-info [role=status]").textContent,
    /0 \/ 111.*筛出 22 项/,
  );
  find('[aria-label="在目录搜索"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "2021");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-card").length, 1),
  );
  assert.match(find(".tv-card b").textContent, /第 57 届/);
  click("日剧学院赏");
  await waitFor(t, () =>
    assert.match(find(".tv-card b")?.textContent ?? "", /第 129 届/),
  );
  assert.match(find(".tv-info [role=status]").textContent, /0 \/ 129/);
  assert.ok(!find(".tv-tab-result"));
  assert.ok(!find('[aria-label="制片地区"]'));
  assert.equal(page.document.querySelectorAll(".tv-card").length, 24);
});

test("SERIES 顶栏跨榜找剧，退出回到原榜原剧，跨榜不产生总排名", async (t) => {
  const { find, click, type, page } = await tvTab(t);
  click("WGA 101");
  await waitFor(t, () =>
    assert.equal(find(".tv-card strong")?.textContent, "黑道家族"),
  );
  find('[aria-label="下一部剧"]').click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Seinfeld"),
  );
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "龙樱");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "龙樱"),
  );
  assert.match(find(".tv-info").textContent, /跨榜搜索.*1 部/);
  assert.equal(find(".tv-card b").textContent, "日剧");
  assert.equal(find(".tv-lists [aria-pressed=true]"), null);
  find('[aria-label="关闭搜索"]').click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Seinfeld"),
  );
  assert.equal(find(".tv-lists [aria-pressed=true]").textContent, "WGA 101");
  assert.deepEqual(page.requests, []);
});

test("SERIES 记住上次的真实榜单，临时搜索和损坏的本机偏好不变成综合榜", async (t) => {
  const { click, find, values } = await tvTab(t);
  click("日剧学院赏");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "直到T恤干透"),
  );
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  const second = await tvTab(t, values);
  assert.equal(second.find(".tv-feature h1").textContent, "直到T恤干透");
  assert.equal(
    second.find(".tv-lists [aria-pressed=true]").textContent,
    "日剧学院赏",
  );
  values.set("afterimage.v1.seriesList", JSON.stringify("constructor"));
  const reopened = await tvTab(t, values);
  assert.equal(reopened.find(".tv-feature h1").textContent, "The Wire");
});

test("SERIES 在同剧两届之间切换，奖项跟随选定季，追剧历程回到相应获奖届次", async (t) => {
  const { find, click, type } = await tvTab(
    t,
    new Map([
      ["afterimage.v1.catalogueSource", JSON.stringify("series")],
      [
        personal,
        JSON.stringify({
          local: [],
          wishes: [],
          bindings: {},
          syncedWishes: [],
          synced: [
            { id: "4061061", title: "紧急救命 第二季", date: "2020-12-01" },
          ],
        }),
      ],
    ]),
  );
  click("日剧学院赏");
  await waitFor(t, () =>
    assert.equal(
      find(".tv-lists [aria-pressed=true]")?.textContent,
      "日剧学院赏",
    ),
  );
  find('[aria-label="在目录搜索"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "紧急救命");
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /S03/),
  );
  assert.match(
    find(".tv-info [role=status]").textContent,
    /看过 1 \/ 129.*筛出 2 项/,
  );
  click("学院赏 第 64 届 获奖 S02");
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /4061061/),
  );
  assert.match(find(".tv-card[aria-pressed=true] b").textContent, /第 64 届/);
  click("追剧历程");
  await waitFor(t, () => assert.ok(find(".tv-entry")));
  find(".tv-entry").click();
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /4061061/),
  );
  assert.match(
    find(".tv-badges [aria-pressed=true]")?.textContent ?? "",
    /第 64 届/,
  );
});

test("追剧历程默认全部，按具体季筛选，未入榜可打开收藏再原位返回", async (t) => {
  const original = JSON.stringify({
    local: [],
    wishes: [],
    bindings: {},
    synced: [
      { id: "2373195", title: "绝命毒师 第一季", date: "2024-09-25" },
      {
        id: "82000001",
        title: "海湾",
        medium: "series",
        date: "2023-01-02",
        rewatches: [{ date: "2025-08-08", note: "海边的风" }],
      },
      { id: "1291557", title: "花样年华", medium: "film", date: "2026-01-02" },
    ],
    syncedWishes: [
      {
        id: "82000002",
        title: "想看剧集",
        medium: "series",
        date: "2026-01-08",
      },
    ],
  });
  const values = new Map([
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
    [personal, original],
  ]);
  const { find, click, page, type } = await tvTab(t, values);
  const button = (name) =>
    find('.tv-history-summary [aria-label="' + name + '"]');
  const count = () => page.document.querySelectorAll(".tv-entry").length;
  click("追剧历程");
  await waitFor(t, () => assert.equal(count(), 3));
  assert.equal(button("全部").getAttribute("aria-pressed"), "true");
  assert.equal(button("全部").querySelector("span").textContent, "2");
  assert.equal(button("未入榜").querySelector("span").textContent, "1");
  assert.match(find(".tv-entry").textContent, /海边的风/);
  button("已入榜").click();
  await waitFor(t, () => assert.equal(count(), 1));
  assert.match(find(".tv-entry").textContent, /绝命毒师/);
  button("未入榜").click();
  await waitFor(t, () => assert.equal(count(), 2));
  type(".tv-journal input", "海边");
  await waitFor(t, () => assert.equal(count(), 1));
  find(".tv-entry").click();
  await waitFor(t, () =>
    assert.equal(find(".archive-detail h2")?.textContent, "海湾"),
  );
  assert.match(
    find('.archive-detail li[aria-current="true"]').textContent,
    /重看.*海边的风/,
  );
  assert.equal(find(".archive-detail a").href, origin + "/subject/82000001/");
  find("dialog .close").click();
  await waitFor(t, () => assert.ok(!find("dialog")));
  assert.equal(button("未入榜").getAttribute("aria-pressed"), "true");
  assert.equal(find(".tv-journal input").value, "海边");
  button("已入榜").click();
  await waitFor(t, () => assert.ok(find(".tv-blank")));
  click("清除筛选");
  await waitFor(t, () => assert.equal(count(), 3));
  assert.equal(button("全部").getAttribute("aria-pressed"), "true");
  assert.equal(values.get(personal), original);
});

test("SERIES 未入选的季从追剧历程打开时不冒用另一季的奖项，跨榜结果只统计命中剧", async (t) => {
  const { find, click, page, type } = await tvTab(
    t,
    new Map([
      ["afterimage.v1.catalogueSource", JSON.stringify("series")],
      [
        personal,
        JSON.stringify({
          local: [],
          wishes: [],
          bindings: {},
          syncedWishes: [],
          synced: [
            { id: "1915312", title: "龙樱 第一季", date: "2025-08-08" },
            { id: "2373195", title: "绝命毒师 第一季", date: "2024-09-25" },
          ],
        }),
      ],
    ]),
  );
  click("追剧历程");
  await waitFor(t, () => assert.ok(find(".tv-entry")));
  find(".tv-entry").click();
  await waitFor(t, () =>
    assert.match(find(".tv-actions a")?.href ?? "", /1915312/),
  );
  assert.equal(find(".tv-badges [aria-pressed=true]"), null);
  assert.match(find(".tv-info").textContent, /本季未入榜/);
  assert.equal(page.document.querySelectorAll(".tv-card").length, 1);
  click("BBC 百佳");
  await waitFor(t, () =>
    assert.equal(
      find(".tv-lists [aria-pressed=true]")?.textContent,
      "BBC 百佳",
    ),
  );
  assert.equal(find(".tv-feature h1")?.textContent, "The Wire");
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "龙樱");
  await waitFor(t, () =>
    assert.match(find(".tv-info").textContent, /跨榜搜索.*1 部.*看过 1 部/),
  );
});

test("SERIES 当前入选来源排在前面，切季不把榜单限定的季说成当前季", async (t) => {
  const { find, click } = await tvTab(t);
  assert.equal(find(".tv-badges button").textContent, "BBC #1");
  click("滚石 #12 S03E11");
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /S03E11/),
  );
  assert.equal(find(".tv-badges button").textContent, "滚石 #12 S03E11");
  find(".tv-volumes button").click();
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /^S01/),
  );
  assert.equal(find(".tv-badges [aria-pressed=true]"), null);
  assert.match(find(".tv-meta").textContent, /入选.*S03E11/);
  click("滚石 #12 S03E11");
  await waitFor(t, () =>
    assert.equal(
      find(".tv-badges [aria-pressed=true]")?.textContent,
      "滚石 #12 S03E11",
    ),
  );
});

test("SERIES 并列名次明确可查，位置计数不会冒充原榜名次", async (t) => {
  const { find, page, type } = await tvTab(t);
  find('[aria-label="在目录搜索"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "#36");
  await waitFor(t, () =>
    assert.equal(page.document.querySelectorAll(".tv-card").length, 2),
  );
  for (const b of page.document.querySelectorAll(".tv-card b"))
    assert.match(b.title, /并列第 36 名/);
  assert.match(find(".tv-badges [aria-pressed=true]").title, /并列第 36 名/);
  assert.match(find(".tv-skip").textContent, /浏览.*1.*2/);
});

test("SERIES 不把待核对队列当作榜单，核对入口返回之前的榜和位置", async (t) => {
  const { find, click } = await tvTab(
    t,
    new Map([
      ["afterimage.v1.catalogueSource", JSON.stringify("series")],
      [
        personal,
        JSON.stringify({
          local: [],
          wishes: [],
          bindings: {},
          syncedWishes: [],
          synced: [
            {
              id: "98765433",
              title: "绝命毒师 第三季",
              year: 2010,
              date: "2022-01-07",
            },
          ],
        }),
      ],
    ]),
  );
  find('[aria-label="下一部剧"]').click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Mad Men"),
  );
  find(".tv-review-queue").click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Breaking Bad"),
  );
  assert.match(find(".tv-info").textContent, /跨榜核对/);
  find(".tv-review-queue").click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "Mad Men"),
  );
  assert.equal(find(".tv-lists [aria-pressed=true]").textContent, "BBC 百佳");
});

test("SERIES IMDb 快照列出留存顺序和实时原榜两个出处，切到独立榜后不会冒用来源", async (t) => {
  const { find, click } = await tvTab(t);
  click("IMDb 250");
  await waitFor(t, () =>
    assert.match(find(".tv-info a")?.href ?? "", /imdb\.com\/chart\/toptv/),
  );
  assert.match(find(".tv-info").textContent, /非实时快照/);
  assert.match(
    find(".tv-info a[href*=github]")?.href ?? "",
    /fallback-tv\.json/,
  );
  click("DFTV 500");
  await waitFor(t, () =>
    assert.match(find(".tv-info a")?.href ?? "", /damnfinetv\.org/),
  );
  assert.match(find(".tv-info").textContent, /独立榜单/);
  assert.ok(!find(".tv-info a[href*=github]"));
});

test("SERIES 榜内搜不到可带着原词跨榜查找，退出不会留在空列表", async (t) => {
  const { find, click, type } = await tvTab(t);
  find('[aria-label="在目录搜索"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "龙樱");
  await waitFor(t, () => assert.ok(find(".tv-blank")));
  assert.ok(find(".tv-blank").textContent.includes("跨榜搜索"));
  click("跨榜搜索");
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "龙樱"),
  );
  assert.equal(find(".tv-find input").value, "龙樱");
  find('[aria-label="关闭搜索"]').click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "The Wire"),
  );
  assert.equal(find(".tv-find input"), null);
});

test("SERIES 地区选项只列本榜实际收录地区，同一入口可找到英、美、日、韩", async (t) => {
  const { find, page, click } = await tvTab(t);
  const regions = () =>
    Array.from(
      page.document.querySelectorAll('[aria-label="制片地区"] option'),
      (option) => option.textContent,
    );
  assert.deepEqual(regions().slice(0, 3), ["全部地区", "英剧", "美剧"]);
  assert.ok(regions().includes("丹麦"));
  assert.ok(!regions().includes("韩剧"));
  click("IMDb 250");
  await waitFor(t, () =>
    assert.deepEqual(regions().slice(0, 5), [
      "全部地区",
      "英剧",
      "美剧",
      "日剧",
      "韩剧",
    ]),
  );
  assert.ok(regions().includes("印度"));
  click("WGA 101");
  await waitFor(t, () =>
    assert.deepEqual(regions(), ["全部地区", "英剧", "美剧"]),
  );
  assert.ok(find(".tv-grid"));
});

test("SERIES 同剧跨榜保留正在看的季，只有限定其他季时才跳转", async (t) => {
  const { find, click } = await tvTab(t);
  find(".tv-volumes button:nth-child(5)").click();
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /^S05/),
  );
  const fifth = find(".tv-actions a").href;
  click("WGA #9");
  await waitFor(t, () =>
    assert.equal(find(".tv-lists [aria-pressed=true]")?.textContent, "WGA 101"),
  );
  assert.equal(find(".tv-actions a").href, fifth);
  click("滚石 #12 S03E11");
  await waitFor(t, () =>
    assert.match(find(".tv-season-title")?.textContent ?? "", /S03E11/),
  );
  const third = find(".tv-actions a").href;
  assert.notEqual(third, fifth);
  click("BBC #1");
  await waitFor(t, () =>
    assert.equal(
      find(".tv-lists [aria-pressed=true]")?.textContent,
      "BBC 百佳",
    ),
  );
  assert.equal(find(".tv-actions a").href, third);
});

test("SERIES 全部收录与七个原榜并列，切换后按剧展示、记住选择，不更改收藏", async (t) => {
  const { click, find, page, values } = await tvTab(t);
  const before = values.get(personal);
  const selected = () => find(".tv-lists [aria-pressed=true]")?.textContent;
  assert.equal(selected(), "BBC 百佳");
  click("全部收录");
  await waitFor(t, () => assert.equal(selected(), "全部收录"));
  assert.equal(find('[aria-label="选择剧单"]').value, "all");
  assert.equal(
    find('[aria-label="排列顺序"] option:checked').textContent,
    "混合浏览",
  );
  assert.match(find(".tv-info").textContent, /7 份榜单.*同剧只计一次/);
  assert.match(find(".tv-info [role=status]").textContent, /看过 0 \/ 890 部/);
  assert.equal(find(".tv-info a"), null);
  assert.equal(find(".tv-card b").textContent, "美剧 · 5 榜");
  assert.equal(find(".tv-badges [aria-pressed=true]"), null);
  assert.match(find(".tv-badges").textContent, /BBC #1/);
  assert.equal(page.document.querySelectorAll(".tv-card").length, 24);
  const reopened = await tvTab(t, values);
  assert.equal(
    reopened.find(".tv-lists [aria-pressed=true]").textContent,
    "全部收录",
  );
  assert.equal(values.get(personal), before);
  assert.deepEqual(page.navigation, []);
});

test("SERIES 在全部收录搜索不丢入口，按剧统计多榜多季，关闭搜索回到原剧", async (t) => {
  const state = new Map([
    ["afterimage.v1.catalogueSource", JSON.stringify("series")],
    [
      personal,
      JSON.stringify({
        local: [],
        wishes: [],
        bindings: {},
        syncedWishes: [],
        synced: [
          { id: "2373195", title: "绝命毒师 第一季", date: "2023-06-08" },
          { id: "3586996", title: "绝命毒师 第二季", date: "2023-07-08" },
        ],
      }),
    ],
  ]);
  const { find, type, page } = await tvTab(t, state, undefined, "all");
  find('[aria-label="下一部剧"]').click();
  await waitFor(t, () =>
    assert.equal(
      find(".tv-card[aria-pressed=true] strong")?.textContent,
      "黑道家族",
    ),
  );
  find('[aria-label="搜索剧集"]').click();
  await waitFor(t, () => assert.ok(find(".tv-find input")));
  type(".tv-find input", "绝命毒师");
  await waitFor(t, () =>
    assert.equal(find(".tv-card strong")?.textContent, "绝命毒师"),
  );
  assert.equal(find(".tv-lists [aria-pressed=true]")?.textContent, "全部收录");
  assert.equal(page.document.querySelectorAll(".tv-card").length, 1);
  assert.equal(page.document.querySelectorAll(".tv-badges button").length, 5);
  assert.match(
    find(".tv-info [role=status]").textContent,
    /看过 1 \/ 890 部.*筛出 1 部/,
  );
  assert.match(find(".tv-pin").textContent, /2\/5/);
  find('[aria-label="关闭搜索"]').click();
  await waitFor(t, () =>
    assert.equal(
      find(".tv-card[aria-pressed=true] strong")?.textContent,
      "黑道家族",
    ),
  );
  assert.equal(find(".tv-find input"), null);
});

test("SERIES 从混合书架翻页选季并跳进原榜，返回全部收录时还在原页原季", async (t) => {
  const { click, find, page } = await tvTab(t, undefined, undefined, "all");
  const label = () => find(".tv-lists [aria-pressed=true]")?.textContent;
  find('[aria-label="下一页"]').click();
  await waitFor(t, () =>
    assert.match(find(".tv-page span")?.textContent ?? "", /25/),
  );
  const cards = page.document.querySelectorAll(".tv-card");
  const target = Array.from(cards).find((card) =>
    /[2-9] 季/.test(card.querySelector("small").textContent),
  );
  assert.ok(target);
  target.click();
  await waitFor(t, () =>
    assert.equal(target.getAttribute("aria-pressed"), "true"),
  );
  find(".tv-volumes button:nth-child(2)").click();
  await waitFor(t, () =>
    assert.match(find(".tv-season-title").textContent, /S02/),
  );
  const original = find(".tv-actions a").href;
  find(".tv-badges button").click();
  await waitFor(t, () => assert.notEqual(label(), "全部收录"));
  click("全部收录");
  await waitFor(t, () => assert.equal(label(), "全部收录"));
  assert.match(find(".tv-page span").textContent, /25/);
  assert.equal(find(".tv-actions a").href, original);
  assert.match(find(".tv-season-title").textContent, /S02/);
});

test("SERIES 混合书架显示多榜数量并可选多榜优先，原榜仍只标原名次", async (t) => {
  const { find, page, click } = await tvTab(t, undefined, undefined, "all");
  const sort = find('[aria-label="排列顺序"]');
  assert.equal(sort.querySelector("[value=sources]")?.textContent, "多榜优先");
  const badges = () =>
    Array.from(
      page.document.querySelectorAll(".tv-card b"),
      (el) => el.textContent,
    );
  assert.deepEqual(badges().slice(0, 3), [
    "美剧 · 5 榜",
    "美剧 · 4 榜",
    "日剧",
  ]);
  sort.querySelector("[value=sources]").selected = true;
  sort.dispatchEvent(
    new page.document.defaultView.Event("change", { bubbles: true }),
  );
  await waitFor(t, () =>
    assert.ok(
      badges()
        .slice(0, 6)
        .every((text) => text.endsWith("5 榜")),
    ),
  );
  assert.match(find(".tv-info [role=status]").textContent, /890 部/);
  click("BBC 百佳");
  await waitFor(t, () => assert.equal(badges()[0], "#1"));
  assert.equal(find('[aria-label="排列顺序"] option[value=sources]'), null);
});

test("SERIES 日剧在豆瓣 WebP 不可用时仍尝试同一张 JPG，混合书架和详情不退回纯文字", async (t) => {
  const { page, find } = await tvTab(t, undefined, undefined, "all");
  const first = ".tv-card:nth-child(3)";
  assert.equal(find(first + " strong").textContent, "直到T恤干透");
  find(first).click();
  await waitFor(t, () =>
    assert.equal(find(".tv-feature h1")?.textContent, "直到T恤干透"),
  );
  for (const selector of [first + " .tv-cover img", ".tv-back .tv-cover img"]) {
    const get = () => find(selector);
    await waitFor(t, () => assert.ok(get()?.src));
    const seen = [];
    while (get() && seen.length < 8) {
      const src = get().src;
      seen.push(src);
      if (src.endsWith("/p2933773245.jpg")) break;
      get().dispatchEvent(new page.document.defaultView.Event("error"));
      await waitFor(t, () => assert.notEqual(get()?.src, src));
    }
    assert.ok(seen.some((url) => url.endsWith("/p2933773245.webp")));
    assert.ok(
      seen.some((url) => url.endsWith("/p2933773245.jpg")),
      JSON.stringify(seen),
    );
    assert.equal(new Set(seen).size, seen.length);
  }
  assert.deepEqual(page.navigation, []);
});

test("SERIES 混合书架优先用日剧的竖海报，横图只在选中后用于顶部", async (t) => {
  const { page, find } = await tvTab(t, undefined, undefined, "all");
  const card = Array.from(page.document.querySelectorAll(".tv-card")).find(
    (el) => el.querySelector("strong").textContent === "银河的一票",
  );
  assert.ok(card);
  const poster = () => card.querySelector(".tv-cover img");
  await waitFor(t, () => assert.ok(poster()?.src));
  const path = "t/p/w342/goU5BxUsRn2w4lui9iw8DVOYaQJ.jpg";
  assert.equal(poster().src, "https://image.tmdb.org/" + path);
  card.click();
  await waitFor(t, () =>
    assert.equal(
      find(".tv-back > img")?.src,
      "https://image.tmdb.org/t/p/w1280/xmYs8FLpfiPMaffQYKKfMz0HyU.jpg",
    ),
  );
  poster().dispatchEvent(new page.document.defaultView.Event("error"));
  await waitFor(t, () =>
    assert.equal(poster()?.src, "https://media.themoviedb.org/" + path),
  );
  assert.deepEqual(page.navigation, []);
});
