import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../public/catalog.json" with { type: "json" };
import {
  blank,
  filmKey,
  indexCatalog,
  library,
  memberViewing,
} from "../src/collection.js";
import { directorIndex } from "../src/directors.js";
import { pollIndex, polls } from "../src/polls.js";

const cc = indexCatalog(catalog);
const { groups, byFilm, index } = directorIndex(cc);

test("a director has one chronological programme across the five lists", () => {
  const [wong] = byFilm.get(147);
  assert.equal(wong.name, "王家卫");
  assert.ok(wong.aliases.includes("Wong Kar-wai"));
  assert.ok(wong.aliases.includes("Wong Kar Wai"));
  assert.deepEqual(
    wong.films.map((f) => f.zh),
    ["阿飞正传", "重庆森林", "堕落天使", "春光乍泄", "花样年华"],
  );
  assert.equal(wong.films.at(-1), cc.byNumber.get(147));
  assert.equal(wong.films[0].poll.brand, "TSPDT");
  assert.equal(byFilm.get(453)[0], wong);
  assert.equal(byFilm.get(filmKey(wong.films[2]))[0], wong);
  // These credits have no shared title that would link the names.
  const fincher = groups.find((g) => g.name === "大卫·芬奇");
  assert.ok(fincher.films.some((f) => f.spine));
  assert.ok(fincher.films.some((f) => f.poll?.director === "David Fincher"));
});

test("single-director boxes link to their individual films, not another viewing", () => {
  const [marker] = byFilm.get(387);
  assert.deepEqual(
    marker.films.map((f) => f.zh),
    ["堤", "日月无光"],
  );
  assert.ok(marker.films.every((f) => f === cc.members.get(filmKey(f))));
  assert.equal(byFilm.get(184)[0], byFilm.get(518)[0]);
  assert.equal(byFilm.get(518)[0].films.length, 56);
  const seen = library(
    { ...blank(), local: [{ spine: 387, date: "2025-07-01" }] },
    index,
  );
  assert.ok(marker.films.every((f) => !memberViewing(f, seen)));
});

test("co-directors share a film but not one another's solo credits", () => {
  const [powell, pressburger] = byFilm.get(44);
  assert.equal(powell.name, "迈克尔·鲍威尔");
  assert.equal(pressburger.name, "艾默利·普莱斯柏格");
  assert.ok(powell.films.some((f) => f.title === "Peeping Tom"));
  assert.ok(!pressburger.films.some((f) => f.title === "Peeping Tom"));
  assert.deepEqual(
    byFilm.get(1159).map((g) => [g.name, g.films.length]),
    [
      ["刘伟强", 3],
      ["麦兆辉", 3],
    ],
  );
  assert.deepEqual(
    byFilm.get(621).map((g) => g.name),
    ["吕克·达内", "让-皮埃尔·达内"],
  );
});

test("mixed boxes cannot give every work all of the box's credits", () => {
  const lower = cc.byNumber.get(239);
  assert.ok(!byFilm.has(239));
  assert.deepEqual(
    lower.program.map((part) => byFilm.get(filmKey(part)).map((g) => g.name)),
    [["黑泽明"], ["让·雷诺阿"]],
  );
  assert.ok(!byFilm.has(900));
  assert.ok(!byFilm.has(filmKey(cc.byNumber.get(100).program[0])));
  assert.ok(!groups.some((g) => /多位导演|^various/i.test(g.name)));
});

test("the unified library resolves every key including uncredited poll films", () => {
  const keys = new Set(cc.members.keys());
  for (const poll of Object.values(polls)) {
    for (const film of pollIndex(poll, cc).films) {
      if (!film.spine) keys.add(filmKey(film));
    }
  }
  assert.equal(index.byNumber.size, cc.byNumber.size);
  assert.deepEqual(new Set(index.members.keys()), keys);
  assert.ok(index.members.has("imdb:tt0032455"));
  assert.ok(!byFilm.has("imdb:tt0032455"));
  const film = index.members.get("imdb:tt0101258");
  const collection = library(
    {
      ...blank(),
      synced: [{ id: String(film.douban), title: film.zh, date: "2026-03-20" }],
    },
    index,
  );
  assert.equal(memberViewing(film, collection).date, "2026-03-20");
});

test("programme and reverse lookup agree, with no duplicate work or box", () => {
  assert.equal(new Set(groups.map((g) => g.id)).size, groups.length);
  for (const group of groups) {
    const { films } = group;
    assert.ok(films.length);
    assert.equal(new Set(films.map(filmKey)).size, films.length);
    for (const [i, film] of films.entries()) {
      assert.ok(!film.program && film.kind !== "set");
      assert.ok(!i || films[i - 1].year <= film.year);
      assert.ok(byFilm.get(filmKey(film)).includes(group));
    }
  }
});
