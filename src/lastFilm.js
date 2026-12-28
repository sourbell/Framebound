import { day, filmKey, group, label, rangeLabel } from "./collection.js";

// A joint credit on a box does not tell us which director made each film.
function singleDirector(name) {
  const credit = name?.trim();
  if (!credit || /[/、,，&;；]|\band\b|多位导演|未知|^various\b/i.test(credit))
    return;
  return credit;
}

function addTo(groups, name, key) {
  if (!groups.has(name)) groups.set(name, new Set());
  groups.get(name).add(key);
}

export function lastFilms(catalog, index, collection, today = day()) {
  if (index.poll || !collection.records.length) return [];
  const watched = new Set(collection.records.map(filmKey));
  const sets = new Map(),
    directors = new Map(),
    ranges = new Map();
  const groups = [];
  const work = (key) => index.byNumber.get(key) ?? index.members.get(key);

  for (const edition of catalog) {
    const { spine, program } = edition;
    if (program) {
      const keys = new Set(program.map(filmKey));
      sets.set(edition, keys);
      // A whole-set mark rules out suggestions, but must never manufacture
      // individual viewing dates or affect the shelf's Spine coverage.
      if (collection.history.has(spine))
        for (const key of keys) watched.add(key);
      for (const key of keys) addTo(ranges, group(spine), key);
    } else if (edition.kind !== "set") {
      addTo(ranges, group(spine), spine);
    }
  }
  for (const film of [...catalog, ...index.members.values()]) {
    if (film.program || film.kind === "set") continue;
    const name = singleDirector(
      film.director ?? index.byNumber.get(film.parentSpine)?.director,
    );
    if (name) addTo(directors, name, filmKey(film));
  }

  function consider(keys, info) {
    const total = keys.size;
    const missing = [...keys].filter((key) => !watched.has(key));
    const count = total - missing.length;
    if (!missing.length || count * 2 <= total) return;
    // Unreleased works still count towards a group's full programme.
    const remaining = [];
    for (const key of missing) {
      const film = work(key);
      if (!film) return;
      const spine = film.spine ?? film.parentSpine;
      const upcoming =
        film.releaseDate > today ||
        index.byNumber.get(spine)?.releaseDate > today;
      remaining.push({ film, spine, upcoming });
    }
    groups.push({ ...info, total, watched: count, remaining });
  }

  for (const [box, keys] of sets) {
    consider(keys, { kind: "set", label: label(box), spine: box.spine });
  }
  for (const [name, keys] of directors)
    consider(keys, { kind: "director", label: name });
  for (const [range, keys] of ranges)
    consider(keys, {
      kind: "range",
      label: rangeLabel(range, catalog.at(-1).spine),
    });

  // Stable ties preserve the catalogue order (sets, directors, then ranges).
  return groups.sort(
    (a, b) =>
      b.watched * a.total - a.watched * b.total ||
      a.remaining.length - b.remaining.length,
  );
}
