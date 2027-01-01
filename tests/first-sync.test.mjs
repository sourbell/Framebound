import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";
import catalog from "../public/catalog.json" with { type: "json" };

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

async function mount(t, protocol, localized = false) {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { window, document } = parseHTML(
    "<html><body><main></main></body></html>",
  );
  const lists = Promise.withResolvers();
  const bridge = {
    currentUser: t.mock.fn(async () => "cinefan"),
    syncAll: t.mock.fn(() => lists.promise),
    mark: t.mock.fn(),
  };
  window.criterionBridge = bridge;
  window.scrollTo = () => {};
  document.fonts = { ready: Promise.resolve() };
  Object.assign(window.HTMLElement.prototype, {
    showModal() {},
    close() {},
    hidePopover() {},
    scrollIntoView() {},
  });
  Object.assign(globalThis, {
    window,
    document,
    location: { protocol, search: "" },
    localStorage: storage(),
    sessionStorage: storage(),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (path) => {
      assert.equal(path, "./catalog.json");
      return { json: async () => catalog };
    },
    requestAnimationFrame: (callback) => queueMicrotask(() => callback(0)),
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ fontSize: "36px" }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  const { App } = await vite.ssrLoadModule("/src/App.jsx");
  const { LanguageProvider } = await vite.ssrLoadModule(
    "/src/LanguageProvider.jsx",
  );
  const root = createRoot(document.querySelector("main"));
  t.after(() => act(() => root.unmount()));
  const render = (key) =>
    act(async () => {
      const app = createElement(App, { key });
      root.render(
        createElement(
          StrictMode,
          null,
          localized ? createElement(LanguageProvider, null, app) : app,
        ),
      );
    });
  await render(1);
  return {
    bridge,
    lists,
    render,
    find: (selector) => document.querySelector(selector),
    personal: () => JSON.parse(localStorage.getItem("afterimage.v1.personal")),
  };
}

test("changing language during an extension read keeps the shelf, account and in-flight sync", async (t) => {
  const values = {};
  const events = new Set();
  let browser = "zh-HK";
  globalThis.chrome = {
    i18n: { getUILanguage: () => browser },
    storage: {
      local: {
        get: async (key) => ({ [key]: values[key] }),
        set: async (data) => {
          Object.assign(values, data);
          const key = Object.keys(data)[0];
          events.forEach((fn) =>
            fn({ [key]: { newValue: values[key] } }, "local"),
          );
        },
      },
      onChanged: {
        addListener: (fn) => events.add(fn),
        removeListener: (fn) => events.delete(fn),
      },
    },
  };
  t.after(() => {
    delete globalThis.chrome;
  });
  const { bridge, lists, find, personal } = await mount(
    t,
    "chrome-extension:",
    true,
  );
  const select = (id) =>
    act(async () => find('[data-language="' + id + '"]').click());
  const lang = () => document.documentElement.lang;
  const cover = find(".spine.current");
  assert.equal(lang(), "zh-TW");
  assert.equal(
    find('[data-language="auto"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.match(find("header").textContent, /觀影歷程/);
  await select("en");
  assert.equal(lang(), "en");
  assert.match(find("header").textContent, /My library/);
  assert.match(find(".first-sync").textContent, /Stop/);
  assert.deepEqual(values, { "framebound.ui.language": "en" });
  browser = "zh-CN";
  await act(async () =>
    window.dispatchEvent(new window.Event("languagechange")),
  );
  assert.equal(lang(), "en");
  const [, progress, signal] = bridge.syncAll.mock.calls[0].arguments;
  await act(async () =>
    progress({
      list: "collect",
      category: "tv",
      page: 2,
      total: 6,
      count: 30,
      expected: 88,
    }),
  );
  assert.match(find(".first-sync").textContent, /Series · Page 2 \/ 6/);
  await select("auto");
  assert.equal(lang(), "zh-CN");
  assert.match(find(".first-sync").textContent, /剧集 · 第 2 \/ 6 页/);
  await act(async () =>
    chrome.storage.local.set({ "framebound.ui.language": "zh-TW" }),
  );
  assert.equal(lang(), "zh-TW");
  assert.equal(find(".spine.current"), cover);
  assert.equal(signal.aborted, false);
  assert.equal(bridge.syncAll.mock.callCount(), 1);
  assert.equal(bridge.currentUser.mock.callCount(), 1);
  assert.equal(bridge.mark.mock.callCount(), 0);
  assert.equal(personal(), null);
  await act(async () => lists.resolve({ watched: [], wishes: [] }));
});

test("extension: one first read survives browsing and is saved only on confirmation", async (t) => {
  const { bridge, lists, render, find, personal } = await mount(
    t,
    "chrome-extension:",
  );
  const click = (node) => act(async () => node.click());
  assert.equal(bridge.syncAll.mock.callCount(), 1);
  const [account, , signal] = bridge.syncAll.mock.calls[0].arguments;
  assert.equal(account, "cinefan");
  assert.equal(find("dialog"), null);
  await click(find('[aria-label="海报墙"]'));
  assert.ok(find(".poster-wall"));
  await click(find(".coverage .source"));
  assert.match(find("dialog").textContent, /停止同步/);
  await click(find("dialog .close"));
  assert.equal(signal.aborted, false);
  await act(async () => {
    lists.resolve({
      watched: [{ id: "1291557", title: "花样年华", date: "2026-01-01" }],
      wishes: [{ id: "1295399", title: "七武士", date: "" }],
    });
  });
  const review = [...find(".first-sync").querySelectorAll("button")].find(
    (button) => button.textContent.includes("查看并导入"),
  );
  await click(review);
  assert.equal(personal(), null);
  assert.equal(bridge.currentUser.mock.callCount(), 1);
  await click(find("dialog .notice .primary"));
  assert.equal(personal().account, account);
  assert.equal(personal().synced[0].id, "1291557");
  assert.equal(personal().syncedWishes[0].id, "1295399");
  const checks = bridge.currentUser.mock.callCount();
  await render(2);
  assert.equal(find(".coverage strong").textContent, "1");
  assert.equal(find(".first-sync"), null);
  assert.equal(bridge.currentUser.mock.callCount(), checks);
  assert.equal(bridge.syncAll.mock.callCount(), 1);
  assert.equal(bridge.mark.mock.callCount(), 0);
});

test("the Vite demo never checks a Douban session or starts a first read", async (t) => {
  const { bridge, find, personal } = await mount(t, "http:");
  assert.equal(find(".coverage .source").textContent, "示例数据");
  assert.equal(bridge.currentUser.mock.callCount(), 0);
  assert.equal(bridge.syncAll.mock.callCount(), 0);
  assert.equal(personal(), null);
});
