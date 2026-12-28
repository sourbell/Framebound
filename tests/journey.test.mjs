import test from "node:test";
import assert from "node:assert/strict";
import { buildJourney } from "../src/journey.js";

const records = Object.freeze(
  [
    { spine: 147, date: "2026-02-15", created: 20, note: "楼梯间" },
    { spine: 147, date: "2026-02-15", created: 10, note: "　 " },
    { spine: 2, date: "2026-01-01" },
    { spine: 147, date: "2023-05-01" },
    { spine: 147, date: "", note: "雨" },
  ].map(Object.freeze),
);

test("an empty diary has no placeholder year or viewings", () => {
  assert.deepEqual(buildJourney([]), {
    groups: [],
    years: [],
    total: 0,
    films: 0,
  });
});

test("preserves same-day order and counts distinct films independently of viewings", () => {
  const { groups, years, total, films } = buildJourney(records);
  assert.deepEqual(years, ["2026", "2023", "unknown"]);
  assert.equal(total, 5);
  assert.equal(films, 2);
  assert.deepEqual(groups[0], {
    year: "2026",
    rows: [
      { entry: records[0], ordinal: 3 },
      { entry: records[1], ordinal: 2 },
      { entry: records[2], ordinal: 1 },
    ],
  });
  assert.equal(groups[1].rows[0].ordinal, 1);
  assert.equal(groups[2].rows[0].ordinal, null);
});

test("rewatches exclude first and undated viewings and retain their original ordinals", () => {
  const { groups, years, total, films } = buildJourney(
    records,
    "rewatch",
    "2026",
  );
  assert.deepEqual(years, ["2026"]);
  assert.deepEqual(
    groups[0].rows.map((r) => r.ordinal),
    [3, 2],
  );
  assert.equal(total, 2);
  assert.equal(films, 1);
  assert.equal(buildJourney(records, "rewatch", "2023").total, 0);
});

test("notes omit blank text and keep all eligible years available during a year filter", () => {
  const notes = buildJourney(records, "notes", "2026");
  assert.deepEqual(notes.years, ["2026", "unknown"]);
  assert.deepEqual(notes.groups, [
    { year: "2026", rows: [{ entry: records[0], ordinal: 3 }] },
  ]);
  assert.equal(notes.total, 1);
  assert.equal(notes.films, 1);
  assert.deepEqual(buildJourney(records, "notes", "unknown").groups, [
    { year: "unknown", rows: [{ entry: records[4], ordinal: null }] },
  ]);
});
