import { filmKey } from "./collection.js";

export function buildJourney(records, filter = "all", year = "") {
  // The library is newest first. Count down before filtering so each viewing
  // keeps its place in the film's history, even across years and on one day.
  const remaining = new Map();
  for (const entry of records) {
    const key = filmKey(entry);
    if (entry.date) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const groups = [];
  const years = new Set();
  const films = new Set();
  let total = 0;
  for (const entry of records) {
    const { date, note } = entry;
    const key = filmKey(entry);
    const ordinal = date ? remaining.get(key) : null;
    if (date) remaining.set(key, ordinal - 1);
    if (filter === "rewatch" && !(ordinal > 1)) continue;
    if (filter === "notes" && !note?.trim()) continue;

    const y = date ? date.slice(0, 4) : "unknown";
    years.add(y);
    if (year && y !== year) continue;
    if (groups.at(-1)?.year !== y) groups.push({ year: y, rows: [] });
    groups.at(-1).rows.push({ entry, ordinal });
    films.add(key);
    total++;
  }
  return { groups, years: [...years], total, films: films.size };
}
