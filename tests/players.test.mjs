import test from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import films from "../public/catalog.json" with { type: "json" };
import { imdbId } from "../src/artwork.js";
import tmdbIds from "../src/tmdb-ids.json" with { type: "json" };
import { shows } from "../src/series.js";
import {
  appLink,
  copyValue,
  defaultLink,
  playerLinks,
  seriesPlayerTarget,
} from "../src/players.js";

const links = (spine) => playerLinks(films.find((f) => f.spine === spine));
const hrefs = (spine) => links(spine).map((link) => link.href);

test("series actions pass the TV namespace and use only confirmed episode coordinates and version IDs", () => {
  const target = (id, n, episode) =>
    seriesPlayerTarget(
      shows.find((t) => t.id === id),
      n,
      episode,
    );
  const links = playerLinks(target("tv1396", 5, "14"));
  assert.deepEqual(links.slice(0, 2).map(appLink), [
    "eplayerx://tmdb-info/detail?id=1396&type=tv&traktSeason=5&traktEpisode=14",
    "rex://tmdb?id=1396&type=tv",
  ]);
  assert.equal(copyValue(links[2]), "1396");
  assert.equal(
    appLink(playerLinks(target("tv1396", 3))[0]),
    "eplayerx://tmdb-info/detail?id=1396&type=tv",
  );
  assert.equal(
    appLink(playerLinks(target("tv121", 29, "10"))[0]),
    "eplayerx://tmdb-info/detail?id=57243&type=tv&traktSeason=3&traktEpisode=10",
  );
  assert.equal(target("tv121", 40).tmdb, 239770);
  assert.equal(target("tv72844", 2).tmdb, 109958);
  assert.equal(target("tv24913", 2).tmdb, 63409);
  assert.equal(target("tv4549", 4).tmdb, 12597);
  assert.equal(target("tv33933", 2).tmdb, 42174);
  assert.equal(target("tv33933", 3).tmdb, 44641);
  for (const key of ["tv313552", "tv287703", "tv156283"])
    assert.notEqual(target(key, 1).tmdb, Number(key.slice(2)));
  assert.ok(
    !playerLinks(target("tv33933", 2)).some((l) => l.href.includes("33933")),
  );
  assert.ok(
    !playerLinks(target("tv1396", 1, "2&foo=x"))[0].href.includes("trakt"),
  );
  assert.ok(!playerLinks(target("tv1668", 5, "14"))[0].href.includes("trakt"));
  assert.ok(!playerLinks(target("tv1396", 5, "17"))[0].href.includes("trakt"));
  for (const s of shows)
    for (let n = 1; n <= s.ids.length; n++) {
      const actions = playerLinks(seriesPlayerTarget(s, n));
      assert.ok(actions.length > 0);
      assert.ok(actions.every((l) => !appLink(l).includes("type=movie")));
    }
});

test("Rex opens the selected movie directly from the main button, menu and box set without a new tab", async (t) => {
  const vite = await createServer({
    configFile: false,
    esbuild: { jsx: "automatic" },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { Player, MemberPlayers, PlayerPreference } =
    await vite.ssrLoadModule("/src/Player.jsx");
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => "Rex" },
  });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  });
  const film = films.find((f) => f.spine === 1317);
  const part = films.find((f) => f.spine === 1159).program[1];
  const html = renderToStaticMarkup(
    createElement(
      PlayerPreference,
      null,
      createElement(Player, { film }),
      createElement(MemberPlayers, { film: part }),
    ),
  );
  const { document } = parseHTML(html);
  const anchors = [...document.querySelectorAll("a")];
  const rex = anchors.filter((a) => a.textContent.includes("Rex"));
  assert.deepEqual(
    rex.map((a) => [a.getAttribute("href"), a.getAttribute("target")]),
    [
      ["rex://tmdb?id=1456349&type=movie", null],
      ["rex://tmdb?id=1456349&type=movie", null],
      ["rex://tmdb?id=11647&type=movie", null],
    ],
  );
});

test("unnumbered movies launch their own TMDB film, never a box or another instalment", () => {
  const box = films.find((f) => f.spine === 1159);
  assert.equal(
    links(1159).some((l) => l.action === "打开影片"),
    false,
  );
  for (const [i, id] of [10775, 11647, 14310].entries()) {
    const part = box.program[i];
    assert.deepEqual(
      playerLinks(part)
        .filter((l) => l.action === "打开影片")
        .map(appLink),
      [
        "eplayerx://tmdb-info/detail?id=" + id + "&type=movie",
        "rex://tmdb?id=" + id + "&type=movie",
      ],
    );
  }
  for (const part of films
    .flatMap((f) => f.program || [])
    .filter((m) => !m.spine)) {
    const direct = playerLinks(part).filter((l) => l.action === "打开影片");
    if (!part.tmdb) {
      assert.ok(
        direct.every(
          (l) => l.player === "Rex" && l.href.endsWith("id=" + part.imdb),
        ),
      );
      continue;
    }
    assert.deepEqual(
      direct.map((l) => l.player),
      ["EplayerX", "Rex"],
    );
    assert.ok(
      direct.every((l) => l.href.endsWith("?id=" + part.tmdb + "&type=movie")),
    );
  }
});

test("EplayerX replaces Infuse without autoplay and respects a Rex preference", () => {
  assert.deepEqual(hrefs(147), [
    "eplayerx://tmdb-info/detail?id=843&type=movie",
    "https://rexnow.tv/tmdb?id=843&type=movie",
    "com.feifeiduck.capyplayer://",
  ]);
  for (const preference of ["Infuse", "EplayerX", null]) {
    assert.equal(
      defaultLink(links(1350), preference).href,
      "eplayerx://tmdb-info/detail?id=694&type=movie",
    );
  }
  assert.equal(
    defaultLink(links(1350), "Rex").href,
    "https://rexnow.tv/tmdb?id=694&type=movie",
  );
  assert.equal(
    defaultLink(links(2), null).href,
    "eplayerx://tmdb-info/detail?id=346&type=movie",
  );
});

test("CapyPlayer copies a TMDB number and only launches the app", () => {
  const capy = defaultLink(links(1350), "CapyPlayer");
  assert.deepEqual(capy, {
    player: "CapyPlayer",
    action: "复制编号并打开",
    href: "com.feifeiduck.capyplayer://",
    query: "694",
  });
  assert.equal(appLink(capy), capy.href);
  assert.equal(copyValue(capy), "694");
  for (const spine of [411, 480]) {
    const available = links(spine);
    assert.equal(defaultLink(available, "CapyPlayer"), available[0]);
    assert.equal(available[0].player, "Rex");
  }
});

test("box sets, multipart editions and missing IDs only offer an honest title search", () => {
  for (const spine of [88, 480, 496]) {
    assert.equal(links(spine).length, 1);
    assert.match(
      defaultLink(links(spine), "EplayerX").href,
      /^https:\/\/rexnow\.tv\/search\?q=.+/,
    );
  }
  assert.deepEqual(hrefs(411).slice(0, 1), [
    "https://rexnow.tv/imdb?id=tt0080196",
  ]);
  assert.equal(
    playerLinks({ title: "A & B? #1" }).at(-1).href,
    "https://rexnow.tv/search?q=A%20%26%20B%3F%20%231",
  );
});

test("TMDB films offer two direct links and CapyPlayer; only other titles offer Rex search", () => {
  const direct = new Set();
  for (const film of films) {
    const result = playerLinks(film);
    assert.ok(result.length);
    for (const link of result) {
      const native = appLink(link);
      if (link.player === "Rex") {
        assert.equal(new URL(link.href).origin, "https://rexnow.tv");
        assert.equal(native.replace("rex://", "https://rexnow.tv/"), link.href);
      } else assert.equal(native, link.href);
      if (link.player !== "CapyPlayer") assert.equal(copyValue(link), native);
    }
    const imdb = imdbId(film);
    const tmdb = tmdbIds[imdb];
    if (tmdb) {
      assert.notEqual(film.kind, "set");
      assert.deepEqual(
        result.map(({ player, href }) => [player, href]),
        [
          [
            "EplayerX",
            "eplayerx://tmdb-info/detail?id=" + tmdb + "&type=movie",
          ],
          ["Rex", "https://rexnow.tv/tmdb?id=" + tmdb + "&type=movie"],
          ["CapyPlayer", "com.feifeiduck.capyplayer://"],
        ],
      );
      assert.equal(copyValue(result[2]), String(tmdb));
      direct.add(tmdb);
    } else {
      const title = film.zh?.trim() || film.title.trim();
      const expected = [
        "https://rexnow.tv/search?q=" + encodeURIComponent(title),
      ];
      if (/^tt\d+$/.test(imdb))
        expected.unshift("https://rexnow.tv/imdb?id=" + imdb);
      assert.ok(result.every((link) => link.player === "Rex"));
      assert.deepEqual(
        result.map((link) => link.href),
        expected,
      );
    }
  }
  assert.equal(direct.size, 1248);
});

test("copy exposes the native direct links or the CapyPlayer search number", () => {
  assert.deepEqual(links(147).map(copyValue), [
    "eplayerx://tmdb-info/detail?id=843&type=movie",
    "rex://tmdb?id=843&type=movie",
    "843",
  ]);
  assert.equal(appLink(links(411)[0]), "rex://imdb?id=tt0080196");
  assert.equal(
    appLink(playerLinks({ title: "A & B? #1" })[0]),
    "rex://search?q=A%20%26%20B%3F%20%231",
  );
});
