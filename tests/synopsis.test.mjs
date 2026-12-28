import assert from "node:assert/strict";
import test from "node:test";
import { createReader, previewText, subjectFor } from "../src/synopsis.js";

const signal = new AbortController().signal;

test("only use the edition or a unique explicitly bound subject", () => {
  const film = { spine: 5, douban: "22" };
  const matched = [
    { id: "11", spine: 5 },
    { id: "33", spine: 5 },
  ];
  assert.equal(subjectFor(film, matched, {}), "22");
  assert.equal(subjectFor(film, matched, { 22: 0 }), undefined);
  assert.equal(subjectFor(film, matched, { 11: 5 }), "11");
  assert.equal(subjectFor(film, matched, { 11: 5, 33: 5 }), undefined);
  assert.equal(
    subjectFor({ ...film, kind: "set" }, matched, { 11: 5 }),
    undefined,
  );
  assert.equal(subjectFor({ spine: 5 }, matched, {}), undefined);
  assert.equal(subjectFor({ spine: 5 }, matched, { 33: 5 }), "33");
});

test("preview skips cast credits but retains plot details", () => {
  const text = "小满（小李 Li 饰）回到岛上（1994 年）。\n天亮了。";
  assert.equal(previewText(text), "小满回到岛上（1994 年）。 天亮了。");
});

test("one request per subject, obsolete selections are not fetched", async () => {
  let now = 0;
  const finish = Promise.withResolvers();
  const calls = [];
  const reader = createReader(
    (id) => {
      calls.push(id);
      return id === "1" ? finish.promise : "第二部";
    },
    null,
    () => now,
  );
  const go = new AbortController();
  const first = reader.read("1", signal);
  const same = reader.read("1", signal);
  const obsolete = reader.read("2", go.signal);
  const last = reader.read("3", signal);
  go.abort();
  now += 2000;
  finish.resolve("第一部");
  await assert.rejects(obsolete, { name: "AbortError" });
  assert.deepEqual(await Promise.all([first, same, last]), [
    "第一部",
    "第一部",
    "第二部",
  ]);
  assert.deepEqual(calls, ["1", "3"]);
});

test("cache is bounded, independent of viewing history and reusable between launches", async () => {
  let now = 0;
  const data = new Map([["afterimage.v1.personal", "unchanged"]]);
  const storage = {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  };
  const lookup = async (id) => "影片" + id;
  const first = createReader(lookup, storage, () => now);
  for (let i = 1; i <= 81; i++) {
    await first.read(String(i), signal);
    now += 2000;
  }
  const next = createReader(
    () => assert.fail("cached"),
    storage,
    () => now,
  );
  assert.equal(next.peek("1"), undefined);
  assert.equal(await next.read("81", signal), "影片81");
  now += 31 * 86400000;
  assert.equal(next.peek("81").fresh, false);
  assert.equal(data.get("afterimage.v1.personal"), "unchanged");
});

test("blocked access pauses all subjects; storage failures never erase a response", async () => {
  let now = 0;
  const calls = [];
  const reader = createReader(
    async (id) => {
      calls.push(id);
      if (id === "1")
        throw Object.assign(new Error("limit"), { code: "blocked" });
      return "恢复";
    },
    {
      getItem() {
        throw Error();
      },
      setItem() {
        throw Error();
      },
    },
    () => now,
  );
  await assert.rejects(reader.read("1", signal), { code: "blocked" });
  now += 5000;
  await assert.rejects(reader.read("2", signal), { code: "blocked" });
  assert.deepEqual(calls, ["1"]);
  now += 900000;
  assert.equal(await reader.read("2", signal), "恢复");
  assert.equal(await reader.read("2", signal), "恢复");
  assert.deepEqual(calls, ["1", "2"]);
});
