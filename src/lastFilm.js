import { day, filmKey, label, recentFirst } from "./collection.js";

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

// Use the ranking's own credits: a CC match may carry the Chinese name
// while the same director's non-CC work only has the original credit.
function rankedGroups(index, consider) {
  const directors = new Map();
  const names = new Map();
  const tops =
    index.poll.brand === "BFI" ? [10, 25, 50, 100] : [10, 50, 100, 250];
  const milestones = new Map(tops.map((n) => [n, new Set()]));
  for (const film of index.films) {
    const { rank, director } = film.poll;
    const key = filmKey(film);
    if (director && !/^various\b/i.test(director)) {
      addTo(directors, director, key);
      // Do not attribute a joint credit to an individual member of the team.
      if (
        singleDirector(director) &&
        singleDirector(film.director) &&
        /\p{Script=Han}/u.test(film.director)
      )
        names.set(director, film.director);
    }
    // Use published ranks, not array offsets: ties can cross a Top cutoff.
    for (const [limit, keys] of milestones) if (rank <= limit) keys.add(key);
  }
  for (const [director, keys] of directors)
    consider(keys, {
      kind: "director",
      label: names.get(director) ?? director,
    });
  for (const [limit, keys] of milestones)
    consider(keys, { kind: "milestone", label: "Top " + limit, limit });
}

function criterionGroups(catalog, index, history, boxEntries, consider) {
  const sets = new Map(),
    directors = new Map();
  function addDirector(film) {
    const name = singleDirector(
      film.director ?? index.byNumber.get(film.parentSpine)?.director,
    );
    if (name) addTo(directors, name, filmKey(film));
  }

  for (const edition of catalog) {
    const { spine, program } = edition;
    if (program) {
      const keys = new Set(program.map(filmKey));
      sets.set(edition, keys);
      // A whole-set mark rules out suggestions, but must never manufacture
      // individual viewing dates or affect the shelf's Spine coverage.
      const boxEntry = history.get(spine)?.[0];
      for (const key of keys) {
        const prior = boxEntries.get(key);
        if (boxEntry && (!prior || recentFirst(boxEntry, prior) < 0))
          boxEntries.set(key, boxEntry);
        // Interleave unnumbered films with other releases in shelf order.
        const member = index.members.get(key);
        if (member) addDirector(member);
      }
    } else if (edition.kind !== "set") {
      addDirector(edition);
    }
  }
  for (const [box, keys] of sets) {
    consider(keys, { kind: "set", label: label(box), spine: box.spine });
  }
  for (const [name, keys] of directors)
    consider(keys, { kind: "director", label: name });
}

export function lastFilms(catalog, index, collection, today = day()) {
  if (!collection.records.length) return [];
  const history = new Map([...collection.history, ...collection.memberHistory]);
  const boxEntries = new Map();
  const groups = [];
  const work = (key) => index.byNumber.get(key) ?? index.members.get(key);
  function consider(keys, info) {
    const total = keys.size;
    let watched = 0;
    for (const key of keys)
      if (history.has(key) || boxEntries.has(key)) watched++;
    if (watched === total || watched * 2 <= total) return;
    // Unreleased works still count towards a group's full programme.
    const items = [];
    for (const key of keys) {
      const film = work(key);
      if (!film) return;
      const spine = film.spine ?? film.parentSpine;
      const upcoming =
        !index.poll &&
        (film.releaseDate > today ||
          index.byNumber.get(spine)?.releaseDate > today);
      const entry = history.get(key)?.[0];
      const boxEntry = boxEntries.get(key);
      const item = { film, spine, upcoming, seen: !!(entry || boxEntry) };
      if (entry) item.entry = entry;
      else if (boxEntry) item.boxEntry = boxEntry;
      items.push(item);
    }
    const remaining = items.filter((item) => !item.seen);
    groups.push({ ...info, total, watched, items, remaining });
  }

  if (index.poll) rankedGroups(index, consider);
  else criterionGroups(catalog, index, history, boxEntries, consider);

  // Stable ties preserve the catalogue order within each list.
  return groups.sort(
    (a, b) =>
      b.watched * a.total - a.watched * b.total ||
      a.remaining.length - b.remaining.length,
  );
}
