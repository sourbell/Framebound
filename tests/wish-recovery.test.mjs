import test from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { createServer } from "vite";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import catalog from "../public/catalog.json" with { type: "json" };
import { blank } from "../src/collection.js";

test("a lost connection saves the wish, restores its film and only retries on confirmation", async (t) => {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { window, document } = parseHTML("<html><body></body></html>");
  const store = () => {
    const map = new Map();
    return {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    };
  };
  const localStorage = store();
  const personal = "afterimage.v1.personal";
  const read = () => JSON.parse(localStorage.getItem(personal));
  localStorage.setItem(
    personal,
    JSON.stringify({
      ...blank(),
      account: "cinefan",
      wishes: [843],
      local: [{ spine: 1316, key: "prior", date: "2026-01-01" }],
    }),
  );
  const attempts = [];
  window.criterionBridge = {
    async mark(...args) {
      attempts.push(args);
      if (attempts.length === 1)
        throw Object.assign(new Error("连接已断开，请刷新。"), {
          code: "reload",
        });
      return { interest: "wish", changed: false };
    },
  };
  document.fonts = { ready: Promise.resolve() };
  Object.assign(window.HTMLElement.prototype, {
    showModal() {},
    close() {},
    hidePopover() {},
  });
  Object.assign(globalThis, {
    window,
    document,
    localStorage,
    sessionStorage: store(),
    location: { protocol: "chrome-extension:" },
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => ({ json: async () => catalog }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ fontSize: "36px" }),
  });
  const { App } = await vite.ssrLoadModule("/src/App.jsx");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  t.after(() => act(() => root.unmount()));
  const render = (key) => act(() => root.render(createElement(App, { key })));
  const click = (node) => act(async () => node.click());
  const find = (selector) => host.querySelector(selector);
  const confirm = () => find("dialog .primary");
  await render(1);
  await click(find('.spine[aria-label^="#1317 "]'));
  await click(find(".wish"));
  assert.equal(confirm().textContent, "加入想看");
  await click(confirm());
  assert.deepEqual(read().wishes, [843, 1317]);
  const refresh = find('.mark-feedback a[target="_top"]');
  assert.equal(refresh?.href, "https://movie.douban.com/framebound");
  assert.doesNotMatch(find(".mark-feedback").textContent, /重试/);
  await click(refresh);
  await render(2);
  assert.equal(find(".wish").textContent, "已想看");
  await click(find(".wish"));
  assert.equal(confirm().textContent, "同步想看到豆瓣");
  assert.deepEqual(attempts, [["cinefan", "37247238", "wish"]]);
  await click(confirm());
  assert.deepEqual(attempts, [attempts[0], attempts[0]]);
  assert.deepEqual(read().wishes, [843]);
  assert.deepEqual(
    read().syncedWishes.map((r) => r.id),
    ["37247238"],
  );
  await click(find(".wish"));
  assert.equal(confirm().textContent, "取消想看");
});
