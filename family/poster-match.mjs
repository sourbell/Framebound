import { normal, searchParams, subject } from "./subject.mjs";
import { posterPath } from "./tmdb-client.mjs";

const dateYear = (date) => Number(date?.slice?.(0, 4)) || 0;
const rowNames = (row) =>
  [row.title, row.name, row.original_title, row.original_name].filter(Boolean);
const tmdbYear = (row) => dateYear(row.release_date || row.first_air_date);
const has = (names, row) =>
  rowNames(row).some((name) => names.includes(normal(name)));
const safeId = (id) => Number.isSafeInteger(id) && id > 0 && id < 1e10;

function matchScore(info, row) {
  const [main, ...aliases] = info.names.map(normal);
  const primary = has([main], row);
  const alias = has(aliases, row);
  if (!primary && !alias) return 0;
  // A localized title AND the original name are independent evidence.
  const both =
    primary &&
    rowNames(row).some(
      (n) =>
        normal(n) !== main &&
        normal(n).length > 1 &&
        aliases.includes(normal(n)),
    );
  return both ? 3 : alias ? 2 : 1;
}
function uniqueBest(scored) {
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score === scored[1]?.score) return undefined;
  return scored[0];
}
export function optionsFor(data, type) {
  const seen = new Set();
  return (data?.results ?? [])
    .filter(
      (r) =>
        !r.adult &&
        safeId(r.id) &&
        rowNames(r).length &&
        !seen.has(r.id) &&
        seen.add(r.id),
    )
    .map((r) => ({
      type,
      id: r.id,
      title: r.title || r.name,
      original: r.original_title || r.original_name,
      year: tmdbYear(r),
      path: posterPath(r.poster_path) ? r.poster_path : null,
    }));
}
export function choosePosters(data, original, fallback) {
  const langs = [...new Set(["zh", original, null, "en"])];
  const rank = (x) => {
    const i = langs.indexOf(x.iso_639_1);
    return i < 0 ? langs.length : i;
  };
  const seen = new Set();
  const out = [];
  for (const art of [...(data?.posters || [])].sort(
    (a, b) => rank(a) - rank(b),
  )) {
    const path = art.file_path;
    if (!posterPath(path) || seen.has(path) || art.aspect_ratio > 0.9) continue;
    seen.add(path);
    out.push({ path, lang: art.iso_639_1 || "" });
  }
  if (posterPath(fallback) && !seen.has(fallback))
    out.splice(out[0]?.lang === "zh" || out[0]?.lang === original ? 1 : 0, 0, {
      path: fallback,
      lang: "",
    });
  return out.slice(0, 24);
}
export async function search(request, type, title) {
  if (
    !["movie", "tv"].includes(type) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 200
  )
    throw Error("请输入片名。");
  return optionsFor(
    await request("search/" + type, searchParams(title.trim())),
    type,
  ).slice(0, 16);
}

const imageParams = (lang) => ({
  language: "zh-CN",
  append_to_response: "images",
  include_image_language: [...new Set(["zh", lang || "en", "en", "null"])].join(
    ",",
  ),
});
export async function artFor(request, { type, id, season = 0, lang }) {
  if (
    !["movie", "tv"].includes(type) ||
    !safeId(id) ||
    !Number.isInteger(season) ||
    season < -1 ||
    season > 99 ||
    (type === "movie" && season)
  )
    throw Error("影视条目无效。");
  const path =
    type + "/" + id + (season ? "/season/" + Math.max(0, season) : "");
  const data = await request(path, imageParams(lang));
  if (
    !data ||
    data.adult ||
    (season ? data.season_number !== Math.max(0, season) : data.id !== id)
  )
    return null;
  const original = data.original_language || lang;
  return {
    id,
    type,
    season,
    year: season ? dateYear(data.air_date) : tmdbYear(data),
    episodeYears: [
      ...new Set(
        (data.episodes || [])
          .map((ep) => dateYear(ep.air_date))
          .filter(Boolean),
      ),
    ],
    title: data.title || data.name,
    preferred: posterPath(data.poster_path) ? data.poster_path : null,
    posters: choosePosters(data.images, original, data.poster_path),
    seasons: (data.seasons || [])
      .filter((s) => s.season_number > 0)
      .map((s) => s.season_number),
  };
}
async function candidates(request, info, items, details) {
  const ranked = [];
  for (const row of items.values()) {
    const score = matchScore(info, row);
    if (!score) continue;
    const year = tmdbYear(row);
    if (
      info.season
        ? year > info.year ||
          (info.season === 1 && year && Math.abs(year - info.year) > 1)
        : year !== info.year
    )
      continue;
    ranked.push({ row, score });
  }
  if (!info.season) return uniqueBest(ranked);
  const checked = [];
  if (ranked.length > 6) return;
  for (const item of ranked) {
    const { row } = item;
    if (!details.has(row.id))
      details.set(
        row.id,
        await artFor(request, {
          type: info.type,
          id: row.id,
          season: info.season,
          lang: row.original_language,
        }),
      );
    const art = details.get(row.id);
    if (
      art?.year === info.year ||
      (item.score === 3 && art?.episodeYears.includes(info.year))
    )
      checked.push({ ...item, art });
  }
  return uniqueBest(checked);
}

export async function resolvePoster(request, row) {
  const info = subject(row);
  if (!info.year || info.uncertain) return { state: "review" };
  const found = new Map(),
    details = new Map();
  const used = new Set();
  for (const query of info.names.slice(0, 4)) {
    if (used.has(normal(query))) continue;
    used.add(normal(query));
    const data = await request("search/" + info.type, searchParams(query));
    if (!Array.isArray(data?.results)) throw Error("TMDB 暂无响应。");
    for (const r of data.results)
      if (!r.adult && safeId(r.id)) found.set(r.id, r);
    const best = await candidates(request, info, found, details);
    if (!best) continue;
    const { row: hit, art } = best;
    // TMDB sometimes attaches one translated series banner to every season.
    // The locale-aware primary poster belongs to the specific season.
    const path =
      art?.preferred ??
      art?.posters[0]?.path ??
      (!info.season ||
      (info.season === 1 && tmdbYear(hit) === info.year && best.score === 3)
        ? hit.poster_path
        : undefined);
    if (!posterPath(path))
      return {
        state: "missing",
        id: hit.id,
        type: info.type,
        season: info.season,
      };
    return {
      state: "found",
      id: hit.id,
      type: info.type,
      season: info.season,
      path,
    };
  }
  // The year-constrained query also covers festival premieres, often not
  // represented by the primary date of a movie's commercial release.
  if (info.type === "movie") {
    const exact = [...found.values()].filter(
      (r) => matchScore(info, r) && tmdbYear(r) === info.year,
    );
    if (exact.length > 1) return { state: "review" };
    const dated = await request("search/movie", {
      ...searchParams(info.names[0]),
      year: info.year,
    });
    const hits = (dated?.results || []).filter(
      (r) =>
        !r.adult &&
        safeId(r.id) &&
        posterPath(r.poster_path) &&
        matchScore(info, r),
    );
    if (hits.length === 1) {
      const hit = hits[0];
      let verified = tmdbYear(hit) === info.year;
      if (!verified && Math.abs(tmdbYear(hit) - info.year) <= 3) {
        const details = await request("movie/" + hit.id, {
          language: "en-US",
          append_to_response: "release_dates,alternative_titles",
        });
        verified =
          details?.id === hit.id &&
          details.release_dates?.results?.some((group) =>
            group.release_dates?.some(
              (date) => dateYear(date.release_date) === info.year,
            ),
          );
      }
      if (verified)
        return {
          state: "found",
          id: hit.id,
          type: "movie",
          season: 0,
          path: hit.poster_path,
        };
    }
    const close = [...found.values()].filter(
      (r) => matchScore(info, r) && Math.abs(tmdbYear(r) - info.year) <= 1,
    );
    if (
      close.length === 1 &&
      matchScore(info, close[0]) === 3 &&
      posterPath(close[0].poster_path)
    )
      return {
        state: "found",
        id: close[0].id,
        type: "movie",
        season: 0,
        path: close[0].poster_path,
      };
  }
  return { state: found.size ? "review" : "missing" };
}
