import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { createServer } from "vite";
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import catalog from "../public/catalog.json" with { type: "json" };
import { blank, filmKey, indexCatalog, library } from "../src/collection.js";
import { pollIndex, polls } from "../src/polls.js";

test("CC and poll details distinguish direct subjects, other editions, parts and search", async (t) => {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const previous = globalThis.window;
  globalThis.window = parseHTML("<html></html>").window;
  t.after(() => {
    globalThis.window = previous;
  });
  const { Links } = await vite.ssrLoadModule("/src/Film.jsx");
  const links = (film) => {
    const html = renderToStaticMarkup(createElement(Links, { film }));
    return [...parseHTML(html).document.querySelectorAll("a")]
      .filter((a) => a.href.includes("douban.com"))
      .map((a) => a.getAttribute("href"));
  };
  const index = indexCatalog(catalog);
  const thousand = pollIndex(polls["tspdt-1000"], index);
  const at = (rank) => thousand.films[rank - 1];
  const west = pollIndex(polls["bfi-2022-critics"], index).films.find(
    (f) => f.zh === "铁西区",
  );
  assert.deepEqual(links(west), links(at(342)));
  const search = new URL(links(west)[0]);
  assert.equal(search.hostname, "search.douban.com");
  assert.equal(search.searchParams.get("search_text"), "铁西区");
  assert.deepEqual(links(at(937)), [
    "https://movie.douban.com/subject/30276449/",
  ]);
  assert.deepEqual(links(at(968)), [
    "https://movie.douban.com/subject/3012443/",
  ]);
  assert.match(
    renderToStaticMarkup(createElement(Links, { film: at(968) })),
    /电视版/,
  );
  assert.deepEqual(links(at(988)), [
    "https://movie.douban.com/subject/1297424/",
    "https://movie.douban.com/subject/1299633/",
  ]);
  assert.deepEqual(links(index.byNumber.get(1352)), [
    "https://movie.douban.com/subject/3089572/",
  ]);
  assert.deepEqual(links(index.byNumber.get(100)), []);
  for (const film of index.members.values()) {
    const urls = links(film);
    if (film.douban) {
      assert.deepEqual(urls, [
        "https://movie.douban.com/subject/" + film.douban + "/",
      ]);
    } else if (film.parentSpine === 900) {
      assert.deepEqual(urls, [
        "https://movie.douban.com/subject/1297424/",
        "https://movie.douban.com/subject/1299633/",
      ]);
    } else {
      assert.equal(film.parentSpine, 100);
      assert.equal(urls.length, 1);
      const url = new URL(urls[0]);
      assert.equal(url.hostname, "search.douban.com");
      assert.equal(
        url.searchParams.get("search_text"),
        "Beastie Boys: " + film.title.replaceAll("’", "'"),
      );
    }
  }
});

test("展开套装 renders distinct remote covers with or without local thumbnails", async (t) => {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { FilmIndex } = await vite.ssrLoadModule("/src/Index.jsx");
  const { window, document } = parseHTML(
    '<html><body><header></header><div class="catalog-anchor"></div></body></html>',
  );
  Object.assign(globalThis, {
    window,
    document,
    IS_REACT_ACT_ENVIRONMENT: true,
    localStorage: { getItem: () => "wall" },
  });
  const host = document.querySelector(".catalog-anchor");
  const root = createRoot(host);
  t.after(() => act(() => root.unmount()));
  const index = indexCatalog(catalog);
  const numbered = new Set(
    catalog
      .flatMap((box) => box.program ?? [])
      .map((part) => part.spine)
      .filter(Boolean),
  );
  const subset = catalog.filter((f) => f.program || numbered.has(f.spine));
  const press = (selector) => act(() => host.querySelector(selector).click());
  await act(() =>
    root.render(
      createElement(FilmIndex, {
        catalog: subset,
        index,
        selected: 1177,
        collection: library(blank(), index),
        wishes: [],
      }),
    ),
  );
  await press(".unfold");
  for (let i = 0; i < 12 && host.querySelector(".load"); i++)
    await press(".load");
  const tiles = [...host.querySelectorAll(".poster-tile")];
  assert.equal(tiles.length, index.members.size + numbered.size);
  const covers = tiles.map((tile) => tile.querySelector(".row-cover img"));
  // Trigger the normal remote fallback for any locally cached covers. No
  // requests or image files are needed in this DOM-only test.
  await act(() => {
    for (const image of covers) {
      if (image.src.startsWith("./art/members/"))
        image.dispatchEvent(new window.Event("error"));
    }
  });
  for (const image of covers) assert.match(image.src, /^https:\/\//);
  assert.equal(new Set(covers.map((image) => image.src)).size, tiles.length);
  const mangrove = host.querySelector('[data-work="work:2020:Mangrove"] img');
  assert.match(
    mangrove.src,
    /^https:\/\/images\.criterion\.com\/films\/.+_small\.jpg$/,
  );
  const large = mangrove.src.replace("_small.jpg", "_large.jpg");
  await act(() => mangrove.dispatchEvent(new window.Event("error")));
  assert.equal(mangrove.src, large);
  assert.match(
    host.querySelector('[data-work="work:1998:Intergalactic"] .slip-title')
      .textContent,
    /Intergalactic/,
  );
});

test("a fresh catalogue follows the active shelf, even after mount effects", async (t) => {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { FilmIndex } = await vite.ssrLoadModule("/src/Index.jsx");
  const { window, document } = parseHTML(
    '<html><body><header></header><div class="catalog-anchor"></div></body></html>',
  );
  let layout = "wall";
  Object.assign(globalThis, {
    window,
    document,
    IS_REACT_ACT_ENVIRONMENT: true,
    localStorage: { getItem: () => layout },
  });
  const host = document.querySelector(".catalog-anchor");
  const root = createRoot(host);
  t.after(() => act(() => root.unmount()));
  const index = indexCatalog(catalog);
  const props = {
    catalog,
    index,
    collection: library(blank(), index),
    wishes: [],
  };
  const render = (selected, shelfStep = null) =>
    act(() => {
      const view = createElement(FilmIndex, {
        ...props,
        selected,
        shelfStep,
        key: layout,
      });
      root.render(createElement(StrictMode, null, view));
    });
  const keys = () =>
    [...host.querySelectorAll("[data-work]")].map((item) =>
      Number(item.dataset.work),
    );
  const lastShelf = catalog
    .filter((film) => film.spine > 1300 && film.spine <= 1400)
    .map((film) => film.spine);
  await render(1350);
  assert.deepEqual(keys(), lastShelf);
  assert.equal(
    host.querySelector('[aria-current="true"]')?.dataset.work,
    "1350",
  );
  await act(() => host.querySelector('[aria-label="列表"]').click());
  assert.deepEqual(keys(), lastShelf);
  layout = "list";
  await render(1354);
  assert.deepEqual(keys(), lastShelf);
  await render(1278, { key: 1278, range: true });
  assert.deepEqual(
    keys(),
    Array.from({ length: 100 }, (_, i) => 1201 + i),
  );
  await act(() => host.querySelector(".wall-start").click());
  assert.equal(keys()[0], 1);

  const tspdt = pollIndex(polls["tspdt-1000"], index);
  layout = "wall";
  props.catalog = tspdt.films;
  props.index = tspdt;
  props.collection = library(blank(), tspdt);
  const rankedKeys = () =>
    [...host.querySelectorAll("[data-work]")].map((item) => item.dataset.work);
  const expected = tspdt.films.map((f) => String(filmKey(f)));
  await render(1104);
  assert.deepEqual(rankedKeys(), expected.slice(0, 50));
  await act(() => host.querySelector(".load").click());
  assert.deepEqual(rankedKeys(), expected.slice(0, 100));
  const last = filmKey(tspdt.films.at(-1));
  await render(last, { key: last, range: true });
  assert.deepEqual(rankedKeys(), expected.slice(-50));
  assert.equal(host.querySelector(".load"), null);
  assert.equal(host.querySelector('[aria-current="true"]')?.dataset.work, last);
  await act(() => host.querySelector('[aria-label="列表"]').click());
  assert.deepEqual(rankedKeys(), expected.slice(-50));
  assert.match(host.querySelector(".poll-foot").textContent, /TSPDT/);
  assert.doesNotMatch(host.querySelector(".poll-foot").textContent, /BFI/);
});
