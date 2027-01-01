import {
  day,
  filmFor,
  filmKey,
  label,
  normalize,
  recentFirst,
  subjectDiary,
} from "./collection.js";
import { filmLocations, polls } from "./polls.js";
import {
  badge,
  includesSeason,
  localKey,
  seasonName,
  seriesLibrary,
  shows,
  tiedRank,
} from "./series.js";

function knownKind(value) {
  return value === "film" || value === "series" ? value : undefined;
}

function medium(item) {
  if (knownKind(item.medium)) return item.medium;
  if (item.show) return "series";
  if (item.film) return "film";
  // A season label identifies the medium, never a relationship to a list.
  const season =
    /(?:第[零〇一二三四五六七八九十百两\d]+[季期]|(?:\bseason\s*\d{1,3}|\bs\d{2,3}))(?:$|[\s:：·（(])/iu;
  return [item.title, ...(item.aliases ?? [])].some((name) =>
    season.test(name.normalize("NFKC")),
  )
    ? "series"
    : "unknown";
}

function locationsFor(film, show, season) {
  const positions = film
    ? filmLocations(film)
        .filter(({ target }) => target != null)
        .map(({ source, row, target, name }) => ({
          list: source,
          target,
          label: row
            ? (polls[source].brand === "BFI"
                ? "BFI " + name.replace(/榜$/, "")
                : polls[source].brand) +
              " #" +
              row.rank
            : (film.parentSpine ? "CC 套装 #" : "CC #") + target,
          tied: row?.tied,
        }))
    : [];
  if (show) {
    for (const source of show.sources) {
      if (!includesSeason(show, source, season.n)) continue;
      positions.push({
        list: source.list,
        source,
        label: badge(show, source),
        tied: tiedRank(source),
      });
    }
  }
  return positions;
}

// A few seasons also feature in the film polls. The two shelves read the
// same Douban rows, but either shelf may hold additional private notes.
function sharedHistory(item, history) {
  const { season } = item;
  if (!history) return season?.entries;
  if (!season?.entries.length) return history;
  const entries = [...history];
  for (const e of season.entries) {
    if (!e.synced) {
      entries.push(e);
      continue;
    }
    let remoteKey = "db" + item.id;
    let localKey = item.localFirst;
    let original = item.firstNote;
    if (e.repeat) {
      const i = Number((e.origin ?? e.key).split(":").at(-1));
      const repeats = item.rewatches;
      const slot = repeats.slice(0, i).filter((r) => r.date === e.date).length;
      remoteKey = "db-rewatch:" + item.id + ":" + e.date + ":" + slot;
      original = repeats[i];
      localKey = original.localKey;
    }
    const at = entries.findIndex(
      (r) => r.key === remoteKey || r.key === localKey,
    );
    if (at < 0) {
      entries.push(e);
      continue;
    }
    const filmEntry = entries[at];
    const otherNote =
      filmEntry.note &&
      filmEntry.note !== original?.note &&
      filmEntry.note !== e.note
        ? filmEntry.note
        : undefined;
    // Keep the editable season key even if only the film side was edited.
    entries[at] = { ...e, otherNote };
  }
  return entries.sort(recentFirst);
}

// Start with the imported subjects. Membership is metadata, never an admission test.
export function personalArchive(data, index, films, tv = seriesLibrary(data)) {
  const rows = new Map();
  for (const item of data.syncedWishes ?? [])
    rows.set(item.id, { ...item, status: "wish" });
  for (const item of data.synced)
    rows.set(item.id, { ...item, status: "watched" });

  // Shelf histories group by work, whereas this view groups by Douban ID.
  // If a manual correction links two editions to one work, attach unkeyed
  // local watches only once, preferring the first watched edition.
  const represented = new Map();
  for (const item of [...films.matched, ...films.matchedWishes]) {
    rows.get(item.id).film = filmFor(index, item);
    const key = filmKey(item);
    if (!represented.has(key)) represented.set(key, item.id);
  }
  const histories = new Map([...films.history, ...films.memberHistory]);
  for (const key of [...histories.keys(), ...films.wishes]) {
    if (represented.has(key)) continue;
    const film = index.byNumber.get(key) ?? index.members.get(key);
    const id =
      film.douban && data.bindings[film.douban] == null
        ? String(film.douban)
        : undefined;
    rows.set(id || "film:" + key, {
      film,
      id,
      title: label(film),
      local: true,
    });
  }

  const { progress } = tv;
  for (const show of shows) {
    for (const season of progress.get(show.id).seasons) {
      if (!season.seen && !season.wish && !season.episode) continue;
      const id = season.id ? String(season.id) : undefined;
      const key = id || localKey(show, season.n);
      const card = rows.get(key) ?? {
        id,
        local: true,
        title:
          show.ids.length > 1
            ? show.cn + " " + seasonName(show, season.n)
            : show.cn,
      };
      rows.set(key, { ...card, show, season });
    }
  }

  const diary = subjectDiary(data.local);
  return Array.from(rows, ([key, item]) => {
    const { film, show, season } = item;
    const work = film && filmKey(film);
    const history = histories
      .get(work)
      ?.filter((e) =>
        e.source
          ? e.id === item.id
          : item.local || represented.get(work) === item.id,
      );
    const entries =
      sharedHistory(item, history?.length ? history : undefined) ??
      (item.status === "watched" ? diary(item) : []);
    const status = entries.length
      ? "watched"
      : season?.episode
        ? "watching"
        : (item.status ?? "wish");
    const date =
      status === "watching"
        ? day(new Date(season.updated))
        : (entries[0]?.date ?? item.date ?? "");
    const locations = locationsFor(film, show, season);
    const year =
      item.year ||
      film?.year ||
      (season?.n > 1 ? show.volumes?.[season.n]?.[0] : show?.year);
    return {
      ...item,
      key,
      date,
      entries,
      status,
      year,
      locations,
      kind: knownKind(data.subjectTypes?.[item.id]) ?? medium(item),
      listCount: new Set(locations.map((p) => p.list)).size,
      search: [
        item.id,
        item.title,
        ...(item.aliases ?? []),
        film?.title,
        film?.zh,
        film?.director,
        show?.cn,
        show?.name,
        show?.native,
        show && seasonName(show, season.n),
        ...entries.flatMap((e) => [e.note, e.otherNote]),
        ...locations.map((p) => p.label),
      ]
        .filter(Boolean)
        .map(normalize)
        .join(" "),
    };
  }).sort(recentFirst);
}

// One timeline per viewer, not per ranking. Keep the season diary's original
// keys so opening a particular rewatch still selects the right editable row.
export function seriesJournal(data, index, films, tv = seriesLibrary(data)) {
  const cards = personalArchive(data, index, films, tv);
  // Old season notes on titles now represented by one whole-series subject
  // are deliberately not attached to that subject in the personal archive.
  const rows = tv.history.filter((entry) => entry.show.legacy);
  for (const item of cards) {
    if (item.kind !== "series" || item.status !== "watched") continue;
    const { show, season } = item;
    for (const [i, entry] of item.entries.entries()) {
      if (season?.entries.some((e) => e.key === entry.key)) {
        rows.push({ ...entry, item, show, n: season.n });
      } else {
        rows.push({
          ...entry,
          item,
          repeat: entry.source
            ? entry.source === "豆瓣短评"
            : i < item.entries.length - 1,
          local: !entry.source,
        });
      }
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function archiveYears(cards, month) {
  const counts = new Map();
  for (const card of cards) {
    const dates = card.entries.length ? card.entries : [card];
    for (const year of new Set(
      dates
        .filter((e) => !month || e.date?.slice(5, 7) === month)
        .map((e) => e.date?.slice(0, 4))
        .filter(Boolean),
    ))
      counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, count]) => ({ year, count }));
}

export function selectArchive(
  cards,
  { kind, status, membership, query, year, month, order } = {},
) {
  const words = (query ?? "")
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
  const results = [];
  for (const card of cards) {
    if ((kind && card.kind !== kind) || (status && status !== card.status))
      continue;
    if (
      (membership === "listed" && !card.listCount) ||
      (membership === "unlisted" && card.listCount) ||
      (membership === "multi" && card.listCount < 2)
    )
      continue;
    if (!words.every((w) => card.search.includes(w))) continue;
    if (year || month) {
      const dates = card.entries.length ? card.entries : [card];
      const match = dates.find(
        ({ date }) =>
          date &&
          (!year || date.startsWith(year)) &&
          (!month || date.slice(5, 7) === month),
      );
      if (!match) continue;
      results.push({ ...card, date: match.date });
    } else results.push(card);
  }
  if (order === "year" || order === "rating") {
    const field = order === "year" ? "year" : "myRating";
    return results.sort(
      (a, b) => (b[field] || 0) - (a[field] || 0) || recentFirst(a, b),
    );
  }
  return year || month ? results.sort(recentFirst) : results;
}

// Only exact IDs qualify as a known local wish; a title is never sufficient.
export function compareImport(data, watched, wishes, index) {
  const ids = (rows) => new Set((rows ?? []).map((r) => String(r.id)));
  const oldSeen = ids(data.synced),
    oldWishes = ids(data.syncedWishes);
  const seen = ids(watched),
    wanted = ids(wishes);
  const difference = (rows, other) =>
    (rows ?? []).filter((item) => !other.has(String(item.id)));
  const local = new Map();
  for (const key of data.wishes) {
    const film = index.byNumber.get(key) ?? index.members.get(key);
    const id = film?.douban && String(film.douban);
    if (
      id &&
      !oldWishes.has(id) &&
      !oldSeen.has(id) &&
      (data.bindings[id] == null || data.bindings[id] === key)
    )
      local.set(id, { id, title: label(film) });
  }
  const addedWatched = difference(watched, oldSeen);
  const missingWatched = difference(data.synced, seen);
  const additions = difference(wishes, oldWishes);
  const missingWishes = difference(data.syncedWishes, wanted);
  const localOnly = [...local.values()].filter(
    (item) => !wanted.has(item.id) && !seen.has(item.id),
  );
  return {
    missingWatched: missingWatched.length,
    missingWishes: missingWishes.length,
    addedWatched: addedWatched.length,
    addedWishes: additions.length,
    localWishes: local.size,
    matchedLocal: additions.filter(({ id }) => local.has(String(id))).length,
    groups: [
      ["新增看过", addedWatched],
      ["移出看过", missingWatched],
      ["新增想看", additions],
      ["移出想看", missingWishes],
      ["保留本机想看", localOnly],
    ].filter(([, rows]) => rows.length),
  };
}
