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
    scrollTo: (...args) => scrolls.push(args),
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
  await waitFor(t, () => assert.equal(checked(), 3));
  assert.match(find(".intersection-count").textContent, /69\s*部/);
  assert.deepEqual(
    Array.from(find(love + " .cross-ranks").children, (el) => el.textContent),
    ["影评人 #5", "导演 #9", "TSPDT #17"],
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
  await waitFor(t, () => assert.equal(checked(), 3));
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
  assert.equal(works().length, 4);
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
  await waitFor(t, () => assert.equal(works().length, 2));
  assert.ok(!find('button.room-work[data-key="147"]'));
  filter("全部").click();
  await waitFor(t, () => assert.equal(works().length, 4));
  find("dialog.director-room .room-close").click();
  await waitFor(t, () => assert.ok(!find("dialog")));
  assert.match(shelf(), /#0147 花样年华/);
  assert.equal(values.get(personal), library);
  assert.deepEqual(navigation, []);
});

test("导演放映室 uses # for all four labels and keeps ties in the tooltip", async (t) => {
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
    ["CC #1134", "影评人 #129", "导演 #22", "TSPDT #35"],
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

async function reviewDiary(t, privateMark, original, repeatDate) {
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
    synced: [{ id: "1291557", title: "花样年华", date: "2020-02-14" }],
    local,
    wishes: [],
    bindings: {},
  });
  const values = new Map([[personal, library]]);
  const writes = [];
  const subject = "/subject/1291557/";
  const interest = "/j/subject/1291557/interest";
  const page = tab(t, "/framebound#subject/1291557/diary", {
    values,
    reply(path, _, options) {
      if (path === subject)
        return (
          signedIn("/") +
          '<meta property="og:url" content="' +
          origin +
          subject +
          '">' +
          '<div id="interest_sect_level"><a name="pbtn-1291557" class="collect_btn"></a>' +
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
  });
  const find = (selector) => page.document.querySelector(selector);
  await waitFor(t, () => assert.ok(find(".timeline .entry")));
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
