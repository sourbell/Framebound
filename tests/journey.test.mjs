import test from "node:test";
import assert from "node:assert/strict";
import { buildAnniversaries, buildJourney } from "../src/journey.js";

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
    slipCount: 0,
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

test("a rewatch slip belongs only to the latest viewing, before year filtering", () => {
  const slips = { 147: "  看楼梯间的光。 ", 2: " ", 52: "不在当前片单" };
  const all = buildJourney(records, "all", "", slips);
  assert.equal(all.slipCount, 1);
  assert.equal(all.total, records.length);
  assert.deepEqual(all.groups, buildJourney(records).groups);
  const view = buildJourney(records, "slips", "", slips);
  assert.deepEqual(view.years, ["2026"]);
  assert.deepEqual(view.groups, [
    {
      year: "2026",
      rows: [{ entry: records[0], ordinal: 3, slip: "看楼梯间的光。" }],
    },
  ]);
  assert.equal(buildJourney(records, "slips", "2023", slips).total, 0);
  assert.equal(buildJourney(records, "slips").total, 0);
});

test("undated and suite member slips use their own film identity, not their box", () => {
  const member = { memberKey: "work:1999:Film", parentSpine: 147, date: "" };
  const slips = { 147: "整套", [member.memberKey]: "单片" };
  const view = buildJourney([...records, member], "slips", "unknown", slips);
  assert.equal(view.slipCount, 2);
  assert.deepEqual(view.years, ["2026", "unknown"]);
  assert.deepEqual(view.groups, [
    { year: "unknown", rows: [{ entry: member, ordinal: null, slip: "单片" }] },
  ]);
});

test("anniversaries keep the original ordinals and same-day viewing order", () => {
  const earlier = { spine: 147, date: "2021-02-15" };
  const member = { memberKey: "work:1999:Film", date: "2020-02-15" };
  const history = [...records.slice(0, 4), earlier, member];
  const view = buildAnniversaries(history, "2027-02-15");
  assert.equal(view.today, "02-15");
  assert.equal(view.nearest, "02-15");
  assert.deepEqual(view.dates, ["01-01", "02-15", "05-01"]);
  assert.deepEqual(view.days.get("02-15"), [
    { entry: records[0], ordinal: 4 },
    { entry: records[1], ordinal: 3 },
    { entry: earlier, ordinal: 1 },
    { entry: member, ordinal: 1 },
  ]);
});

test("anniversaries count only valid dates in prior years", () => {
  const skipped = [
    "2027-10-01",
    "2026-12-31",
    "2026-05-01",
    "2026-01-01",
    "2025-02-29",
    "2024-04-31",
    "2023-13-01",
    "2023-00-12",
    "2023-2-03",
    "2023-01",
    "0000-01-01",
    "",
    null,
    undefined,
  ].map((date) => ({ spine: 147, date }));
  assert.deepEqual(buildAnniversaries(skipped, "2026-05-01"), {
    today: "05-01",
    days: new Map(),
    dates: [],
    nearest: null,
  });
  const entry = { spine: 147, date: "2025-05-01" };
  const view = buildAnniversaries([entry, ...skipped], "2026-05-01");
  assert.deepEqual(view.days.get("05-01"), [{ entry, ordinal: 1 }]);
});

test("nearest wraps across New Year and favours an earlier day in a tie", () => {
  const nearest = (today, ...dates) =>
    buildAnniversaries(
      dates.map((md) => ({ spine: 1, date: "2024-" + md })),
      today,
    ).nearest;
  assert.equal(nearest("2026-01-01", "12-31", "01-02"), "12-31");
  assert.equal(nearest("2026-12-31", "12-29", "01-01"), "01-01");
  assert.equal(nearest("2026-03-01", "03-02", "02-28"), "02-28");
  assert.equal(nearest("2028-03-01", "03-02", "02-28"), "03-02");
});

test("leap-day memories remain a separate date even in common years", () => {
  const entries = [{ spine: 147, date: "2024-02-29" }];
  for (const today of ["2025-02-28", "2025-03-01", "2028-02-29"]) {
    const view = buildAnniversaries(entries, today);
    assert.deepEqual(view.dates, ["02-29"]);
    assert.equal(view.nearest, "02-29");
    assert.equal(view.days.has(view.today), today === "2028-02-29");
  }
});
