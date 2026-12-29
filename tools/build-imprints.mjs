import { filmKey, indexCatalog } from "../src/collection.js";
import { pollIndex, polls } from "../src/polls.js";

// Compact public data for /subject/:id only. A negative CC number is a
// parent set; a negative BFI rank is a tie. Zero means absent from that list.
export function buildImprints(catalog) {
  const cc = indexCatalog(catalog);
  const owners = new Map();
  const result = {};
  function add(film, column, value) {
    const id = String(film.douban);
    if (!/^[1-9]\d*$/.test(id) || film.program || film.kind === "set") return;
    const key = filmKey(film);
    if (owners.has(id) && owners.get(id) !== key) {
      // Never let a later list silently reclaim an ambiguous subject.
      owners.set(id, null);
      delete result[id];
      return;
    }
    owners.set(id, key);
    const row = (result[id] ??= [0, 0, 0, 0]);
    row[column] = value;
  }

  // Iterate the works, not byId (which would hide collisions). indexCatalog
  // already selects the canonical parent for shorts on multiple releases.
  for (const film of cc.byNumber.values()) add(film, 0, film.spine);
  for (const film of cc.members.values()) add(film, 0, -film.parentSpine);
  const sources = ["bfi-2022-critics", "bfi-2022-directors", "tspdt-1000"];
  for (const [i, source] of sources.entries()) {
    for (const film of pollIndex(polls[source], cc).films) {
      const { tied, rank } = film.poll;
      add(film, i + 1, tied ? -rank : rank);
    }
  }
  return result;
}
