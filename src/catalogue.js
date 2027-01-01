import {
  filmKey,
  findFilm,
  matchingMembers,
  memberViewing,
  searchCatalog,
  shelfGroup,
} from "./collection.js";
import { imdbId } from "./artwork.js";
import { edition } from "./editions.js";
import { memberArt, singleDiscPoster } from "./member-art.js";
import thumbnails from "./member-thumbnails.json" with { type: "json" };
import imdbData from "./imdb-ratings.json" with { type: "json" };
import doubanData from "./douban-ratings.json" with { type: "json" };
import categories from "./film-categories.json" with { type: "json" };
import pollCategories from "./bfi-categories.json" with { type: "json" };
import pollRatings from "./bfi-ratings.json" with { type: "json" };
import tspdtRatings from "./tspdt-ratings.json" with { type: "json" };
import { filmLocations, filterPoll } from "./polls.js";

export const snapshots = {
  imdb: imdbData.asOf,
  douban: doubanData.asOf,
  doubanSource: doubanData.source,
};
export const sorts = {
  spine: "Spine 编号",
  rank: "榜单排名",
  ...(snapshots.imdb && { imdb: "IMDb 评分" }),
  ...(snapshots.douban && { douban: "豆瓣评分" }),
  year: "上映年份",
  watched: "观看日期",
};
export const initialFacets = {
  decade: "",
  country: "",
  genre: "",
  month: "",
  unfold: false,
  exclusive: false,
};
export const decadeOf = (year) =>
  year ? Math.floor(year / 10) * 10 + " 年代" : "";
export const isRating = (key) => key === "imdb" || key === "douban";

export function metadata(film) {
  if (film.program || film.kind === "set") return {};
  if (film.poll?.facts) return film.poll.facts;
  const id = film.imdb ?? imdbId(film);
  if (film.memberKey?.startsWith("imdb:") && film.poll) {
    return {
      countries: film.countries,
      genres: film.genres,
      ...tspdtRatings.films[id],
      imdbDate: tspdtRatings.imdbAsOf,
    };
  }
  if (film.poll?.brand === "TSPDT" && film.poll.id === "tt0030522") {
    return { countries: ["德国"], genres: ["纪录片"] };
  }
  if (film.poll && !film.poll.cc) {
    return {
      countries: [],
      genres: [],
      ...pollCategories[id],
      ...pollRatings.films[id],
      imdbDate: pollRatings.imdbAsOf,
    };
  }
  const details = categories.films[id];
  // A subject can acquire a verified Douban ID after the ratings snapshot.
  // Preserve the reviewed crosswalk when there is no direct rating yet.
  const direct = doubanData.ratings[film.douban];
  const douban = direct ?? doubanData.imdbRatings[id];
  return {
    imdb: imdbData.ratings[id],
    douban,
    doubanDate:
      direct != null ? doubanData.dates[film.douban] : doubanData.imdbDates[id],
    countries: details?.countries ?? [],
    genres: details?.genres ?? [],
    poster: details?.poster,
  };
}

// Programme rows are compact references, not full catalogue editions.
export function programFilm(index, part) {
  return part.spine
    ? index.byNumber.get(part.spine)
    : index.members.get(filmKey(part));
}

export function coverArt(film, large = false) {
  const art = edition(film);
  const name = film.spine
    ? thumbnails[film.spine]
    : film.parentSpine && thumbnails[film.imdb ?? film.memberKey];
  if (name) art.local = "./art/members/" + name;
  if (!film.memberKey)
    return { ...art, ...singleDiscPoster(imdbId(film), large) };
  // An unnumbered work may inherit the sleeve colour, never the box image.
  const poster = film.poster ?? metadata(film).poster;
  return { ...art, ...memberArt(film, poster, large) };
}

// Options describe individual works; a box is not a film with a blended score.
export function makeCatalogue(catalog, index) {
  const films = index.poll
    ? catalog
    : [...catalog.filter((f) => !f.program), ...index.members.values()];
  const info = new Map();
  const locations = new Map();
  const genres = new Map(),
    countries = new Map(),
    decades = new Map();
  function tally(map, value) {
    if (value) map.set(value, (map.get(value) || 0) + 1);
  }
  for (const f of films) {
    const key = filmKey(f);
    const meta = metadata(f);
    info.set(key, meta);
    locations.set(
      key,
      filmLocations(f).filter(({ target }) => target != null),
    );
    tally(decades, decadeOf(f.poll?.year ?? f.year));
    for (const name of meta.countries) tally(countries, name);
    for (const name of meta.genres) tally(genres, name);
  }
  const ranked = (map) =>
    [...map.keys()].sort(
      (a, b) => map.get(b) - map.get(a) || a.localeCompare(b, "zh-CN"),
    );
  return {
    poll: index.poll,
    catalog,
    films,
    info,
    locations,
    options: {
      country: ranked(countries),
      genre: ranked(genres),
      decade: [...decades.keys()].sort().reverse(),
    },
  };
}

function matchesWork(film, info, { decade, country, genre }) {
  const meta = info.get(filmKey(film));
  return (
    (!decade || decade === decadeOf(film.poll?.year ?? film.year)) &&
    (!country || meta?.countries.includes(country)) &&
    (!genre || meta?.genres.includes(genre))
  );
}
function compareValues(a, b, desc) {
  // An absent date or score stays last, even for an ascending sort.
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  return (a < b ? -1 : a > b ? 1 : 0) * (desc ? -1 : 1);
}
// The default catalogue starts at the same boundary as the physical shelf.
// Count real rows: the last shelf can be partial and BFI ranks can be tied.
export function shelfPage(rows, key) {
  const at = rows.findIndex(({ film }) => filmKey(film) === key);
  if (at < 0) return { start: 0, limit: 50 };
  const group = shelfGroup(rows[at].film);
  let start = at,
    end = at + 1;
  while (start > 0 && shelfGroup(rows[start - 1].film) === group) start--;
  while (end < rows.length && shelfGroup(rows[end].film) === group) end++;
  return { start, limit: end - start };
}

// Match the work, not its Spine position or a potentially tied BFI rank.
export function posterRowStart(rows, key, columns, origin = 0) {
  const at = rows.findIndex(({ film }) => filmKey(film) === key);
  return at < 0 ? null : at - ((at - origin) % columns);
}

export function browseCatalogue(
  model,
  collection,
  {
    state = "全部",
    wishes = [],
    query = "",
    facets = initialFacets,
    sort = model.poll ? "rank" : "spine",
    top = 0,
    cc = false,
    intersection = [],
    desc = false,
  } = {},
) {
  const { catalog, films, info } = model;
  const { decade, country, genre, month, unfold } = facets;
  const hasFacets = !!(country || genre || decade);
  // A ranking always identifies a film, never its containing box. Likewise
  // a BFI wish for a single work must remain visible with boxes collapsed.
  const titles =
    intersection.length || (unfold && state !== "套装")
      ? films
      : !model.poll && state === "想看"
        ? [
            ...catalog,
            ...films.filter((f) => f.memberKey && wishes.includes(filmKey(f))),
          ]
        : catalog;
  // Searching for a box by name or Spine should still work after unfolding it.
  // Members of overlapping editions are already deduplicated in films.
  let matches;
  if (model.poll) {
    matches = filterPoll(catalog, collection, { query, top, cc });
  } else if (titles === films && query.trim()) {
    const inside = new Set(
      catalog
        .filter((box) => box.program && findFilm(box, query))
        .flatMap((box) => box.program.map(filmKey)),
    );
    matches = films.filter((f) => inside.has(filmKey(f)) || findFilm(f, query));
  } else matches = searchCatalog(titles, query);
  const rows = [];
  for (const film of matches) {
    const { spine, program } = film;
    const key = filmKey(film);
    if (facets.exclusive && model.locations.get(key)?.length !== 1) continue;
    const locations = intersection.length ? model.locations.get(key) : null;
    if (
      locations &&
      !intersection.every((id) => locations.some(({ source }) => source === id))
    )
      continue;
    const wished = wishes.includes(key);
    if ((state === "想看" && !wished) || (state === "套装" && !program))
      continue;
    const direct = !!model.poll || findFilm(film, query);
    const hits = program && !direct ? matchingMembers(program, query) : null;
    let candidates =
      program && (hits || hasFacets)
        ? (hits ?? program).filter((m) => matchesWork(m, info, facets))
        : null;
    if (
      (candidates && !candidates.length) ||
      (!program && !matchesWork(film, info, facets))
    )
      continue;

    const entry = memberViewing(film, collection, month);
    let count = 0,
      latest = entry?.date || null;
    if (program) {
      for (const part of program) {
        const record = memberViewing(part, collection, month);
        if (!record) continue;
        count++;
        if (candidates && !candidates.includes(part)) continue;
        if (record.date && (!latest || record.date > latest))
          latest = record.date;
      }
    }
    const watched = !!(entry || count);
    if (
      ((state === "已看" || month) && !watched) ||
      (state === "未看" && watched)
    )
      continue;
    // When searching inside a set, never use a sibling's date to match a particular title.
    if (candidates && (state === "已看" || month) && !entry) {
      candidates = candidates.filter((m) =>
        memberViewing(m, collection, month),
      );
      if (!candidates.length) continue;
    }
    const score = isRating(sort) ? info.get(key)?.[sort] : undefined;
    const value =
      sort === "rank"
        ? film.poll.rank
        : sort === "spine"
          ? (spine ?? film.parentSpine)
          : sort === "year"
            ? (film.poll?.year ?? film.year)
            : sort === "watched"
              ? latest
              : score;
    rows.push({
      film,
      ...(locations && { locations }),
      entry,
      count,
      wished,
      score,
      latest,
      value,
      direct,
      candidates,
    });
  }
  return rows.sort(
    (a, b) =>
      (sort === "spine" ? Number(b.direct) - Number(a.direct) : 0) ||
      compareValues(a.value, b.value, desc) ||
      Number(b.direct) - Number(a.direct) ||
      (model.poll
        ? a.film.poll.rank - b.film.poll.rank
        : (a.film.spine ?? a.film.parentSpine) -
          (b.film.spine ?? b.film.parentSpine)),
  );
}
