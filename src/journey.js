import { filmKey } from "./collection.js";

export function buildJourney(records, filter = "all", year = "", rewatchSlips) {
  // The library is newest first. Count down before filtering so each viewing
  // keeps its place in the film's history, even across years and on one day.
  const remaining = new Map();
  for (const entry of records) {
    const key = filmKey(entry);
    if (entry.date || entry.undatedFirst)
      remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const groups = [];
  const years = new Set();
  const films = new Set();
  const slipped = new Set();
  let total = 0;
  for (const entry of records) {
    const { date, note } = entry;
    const key = filmKey(entry);
    const ordinal = date || entry.undatedFirst ? remaining.get(key) : null;
    if (ordinal) remaining.set(key, ordinal - 1);
    // A slip belongs to the film, not to each viewing. Anchor it before
    // filtering years so it can only appear in the most recent year.
    const slip = !slipped.has(key) && rewatchSlips?.[key]?.trim();
    if (slip) slipped.add(key);
    if (filter === "slips" && !slip) continue;
    if (filter === "rewatch" && !(ordinal > 1)) continue;
    if (filter === "notes" && !note?.trim()) continue;

    const y = date ? date.slice(0, 4) : "unknown";
    years.add(y);
    if (year && y !== year) continue;
    if (groups.at(-1)?.year !== y) groups.push({ year: y, rows: [] });
    const row = { entry, ordinal };
    if (filter === "slips") row.slip = slip;
    groups.at(-1).rows.push(row);
    films.add(key);
    total++;
  }
  return {
    groups,
    years: [...years],
    total,
    films: films.size,
    slipCount: slipped.size,
  };
}

export function buildAnniversaries(records, today) {
  const year = today.slice(0, 4);
  const valid = records.filter(({ date, undatedFirst }) => {
    if (undatedFirst) return true;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
      return false;
    if (date.startsWith("0000") || date.slice(0, 4) >= year) return false;
    const time = Date.parse(date);
    return (
      Number.isFinite(time) && new Date(time).toISOString().startsWith(date)
    );
  });
  const days = new Map();
  // Count every valid viewing before grouping by month and day, not just
  // viewings on the selected anniversary. The source is already newest first.
  for (const group of buildJourney(valid).groups) {
    for (const row of group.rows) {
      if (!row.entry.date) continue;
      const md = row.entry.date.slice(5);
      if (!days.has(md)) days.set(md, []);
      days.get(md).push(row);
    }
  }
  const dates = [...days.keys()].sort();
  const md = today.slice(5);
  const nearest = days.has(md) ? md : nearestDay(dates, today, year);
  return { today: md, days, dates, nearest };
}

function nearestDay(dates, today, year) {
  // UTC arithmetic on date strings avoids DST shifts in the local calendar.
  const day = 86400000;
  const now = Date.parse(today);
  const span =
    (Date.parse(year + "-12-31") - Date.parse(year + "-01-01")) / day + 1;
  let nearest = null;
  let distance = Infinity;
  for (const md of dates) {
    // Keep February 29 between its neighbours on a non-leap calendar.
    const time =
      md === "02-29" && span === 365
        ? Date.parse(year + "-02-28") + day / 2
        : Date.parse(year + "-" + md);
    const forward = ((time - now) / day + span) % span;
    const delta = forward > span / 2 ? forward - span : forward;
    if (Math.abs(delta) < distance || delta === -distance) {
      distance = Math.abs(delta);
      nearest = md;
    }
  }
  return nearest;
}
