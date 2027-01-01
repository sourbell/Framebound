import critics from "./bfi-critics-2022.json" with { type: "json" };
import directors from "./bfi-directors-2022.json" with { type: "json" };
import thousand from "./tspdt-2026.json" with { type: "json" };
import extra from "./tspdt-meta.json" with { type: "json" };
import memberStills from "./tspdt-stills.json" with { type: "json" };
import { backdrop } from "./artwork.js";
import { letterboxdPoll, letterboxdSource } from "./letterboxd.js";
import yearEnd from "./letterboxd-2026.json" with { type: "json" };
import {
  filmKey,
  findFilm,
  indexCatalog,
  memberViewing,
  normalize,
} from "./collection.js";

const byId = new Map([...directors, ...critics].map((row) => [row.id, row]));
const bfiStill = (image) =>
  "https://core-cms.bfi.org.uk/sites/default/files/styles/responsive/public/" +
  image +
  "/960x540-cropped/" +
  image.split("/").at(-1);
const tspdtRows = thousand.map(
  ([rank, id, title, director, year, image, key]) => {
    const prior =
      typeof key === "string" && key.startsWith("bfi:")
        ? byId.get(key.slice(4))
        : undefined;
    const identity =
      prior?.identity ?? (extra[id] && { imdb: id, ...extra[id] });
    const path = identity?.backdrop ?? memberStills[id];
    return {
      rank,
      id,
      title,
      director,
      year: parseInt(year),
      image,
      key,
      yearLabel: typeof year === "string" ? year : undefined,
      cc: identity ? undefined : key,
      identity,
      tied: false,
      still: prior
        ? bfiStill(prior.image)
        : path
          ? "https://image.tmdb.org/t/p/w1280" + path
          : undefined,
    };
  },
);
export const polls = {
  "bfi-2022-critics": {
    brand: "BFI",
    label: "BFI 2022",
    name: "影评人榜",
    heading: ["The Greatest Films", "of All Time"],
    top: 100,
    url: "https://www.bfi.org.uk/sight-and-sound/greatest-films-all-time",
    rows: critics,
  },
  "bfi-2022-directors": {
    brand: "BFI",
    label: "BFI 2022",
    name: "导演榜",
    heading: ["Directors’ 100", "Greatest Films of All Time"],
    note: "含并列名次",
    top: 25,
    url: "https://www.bfi.org.uk/sight-and-sound/directors-100-greatest-films-all-time",
    rows: directors.map((row) => ({ ...byId.get(row.id), ...row })),
  },
  "tspdt-1000": {
    brand: "TSPDT",
    label: "TSPDT",
    name: "千片榜",
    year: 2026,
    heading: ["The 1,000 Greatest Films", "of All Time"],
    top: 100,
    url: "https://theyshootpictures.com/gf1000_all1000films_table.php",
    rows: tspdtRows,
    paged: true,
  },
  [letterboxdSource]: letterboxdPoll(yearEnd),
};

const workKey = (row) => row.key ?? row.cc ?? "bfi:" + row.id;
const rankings = Object.entries(polls).map(([source, poll]) => ({
  source,
  name: poll.name,
  rows: new Map(poll.rows.map((row) => [workKey(row), row])),
}));

// A set is a shelf destination, never the identity of an individual film.
// An unnumbered work can have multiple ranks and no Spine of its own.
export function filmLocations(film) {
  const key = filmKey(film);
  const criterion = {
    source: "criterion",
    target: film.spine ?? film.parentSpine,
  };
  if (film.program) return [criterion];
  return [
    criterion,
    ...rankings.map(({ source, name, rows }) => {
      const row = rows.get(key);
      return { source, name, row, target: row && key };
    }),
  ];
}

export function pollIndex(poll, cc) {
  // Ranks (including ties) belong to a poll, never to the diary. Reuse the
  // actual edition / programme key, or the first verified external work key.
  const films = poll.rows.map((row) => {
    const { cc: key, id, image, title, director, year, identity, slug } = row;
    const shared = cc.byNumber.get(key) ?? cc.members.get(key);
    const work = shared ?? {
      memberKey: workKey(row),
      title,
      director,
      year,
      ...identity,
    };
    const still =
      poll.brand === "BFI"
        ? bfiStill(image)
        : (row.still ??
          (shared?.spine ? backdrop(shared) : undefined) ??
          (poll.brand === "TSPDT" && image
            ? "https://theyshootpictures.com/resources/GF1000_Images_New/" +
              image
            : backdrop(work)));
    return {
      ...work,
      ...row.editionOverride,
      director: work.director || director,
      aliases: [
        ...new Set([...(work.aliases || []), title, ...(row.aliases ?? [])]),
      ],
      poll: {
        ...row,
        brand: poll.brand,
        label: poll.label + " · " + poll.name,
        url:
          row.url ??
          (slug ? "https://www.bfi.org.uk/film/" + id + "/" + slug : poll.url),
        still,
      },
    };
  });
  const index = indexCatalog(
    films.filter((f) => f.spine),
    films.filter((f) => !f.spine),
  );
  return { ...index, films, poll };
}

export function filterPoll(
  films,
  collection,
  { query = "", status = "", top = 0, cc = false } = {},
) {
  const text = query.trim();
  const needle = normalize(text);
  return films.filter((f) => {
    const row = f.poll;
    if ((top && row.rank > top) || (cc && !row.cc)) return false;
    if (status && !!memberViewing(f, collection) !== (status === "seen"))
      return false;
    if (!text) return true;
    if (/^#\d+$/.test(text))
      return (f.spine ?? f.parentSpine) === Number(text.slice(1));
    if (/^=?(?:\d{1,3}|1000)$/.test(text))
      return row.rank === Number(text.replace("=", ""));
    return (
      findFilm(f, text) ||
      (needle && normalize(row.director).includes(needle)) ||
      (needle &&
        row.directorAliases?.some((alias) =>
          normalize(alias).includes(needle),
        )) ||
      String(row.year) === text
    );
  });
}
