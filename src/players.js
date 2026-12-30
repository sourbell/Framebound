import { imdbId } from "./artwork.js";
import tmdbIds from "./tmdb-ids.json" with { type: "json" };

// The shelf groups a few related programmes together. A later production
// must not point at season one of its predecessor, even when names coincide.
export function seriesEdition(show, n) {
  if (!show.editions || !n) return show;
  const override = Object.entries(show.editions ?? {}).findLast(
    ([start]) => n >= Number(start),
  );
  const era = show.eras?.findLast(([start]) => n >= start)?.[1];
  const cn =
    show.labels?.[n - 1] || (era && !/^\d+$/.test(era) ? era : show.cn);
  if (!override) return { ...show, cn };
  const [start, [tmdb, name, poster, back]] = override;
  const year = show.volumes?.[start]?.[0] || show.year;
  return { ...show, tmdb, cn, year, name, poster, back, imdb: undefined };
}
export function seriesPlayerTarget(show, n, episode) {
  const edition = seriesEdition(show, n);
  const tmdb = Object.hasOwn(edition, "tmdb")
    ? edition.tmdb
    : /^tv[1-9]\d*$/.test(show.id)
      ? Number(show.id.slice(2))
      : null;
  const era = show.eras?.findLast(([start]) => n >= start);
  const season = era ? n - era[0] + 1 : n;
  const title =
    era && /^\d+$/.test(era[1]) ? edition.cn + " " + era[1] : edition.cn;
  return {
    kind: "series",
    tmdb,
    title,
    memberKey: show.id + ":" + n,
    imdb:
      !tmdb && !show.eras && (!show.labels || n === 1) ? show.imdb : undefined,
    ...(episode &&
      !show.labels &&
      !show.whole &&
      !show.splitEpisodes?.includes(n) &&
      /^[1-9]\d{0,3}$/.test(episode) &&
      (!show.episodes?.[n] || Number(episode) <= show.episodes[n]) && {
        season,
        episode: Number(episode),
      }),
  };
}

// These are provider IDs, never Criterion spines, still paths or Douban IDs.
export function playerLinks(film) {
  const series = film.kind === "series";
  const imdb = series ? film.imdb : (film.imdb ?? imdbId(film));
  const tmdb = series ? film.tmdb : (film.tmdb ?? tmdbIds[imdb]);
  if (Number.isSafeInteger(tmdb) && tmdb > 0) {
    const target = tmdb + (series ? "&type=tv" : "&type=movie");
    const episode =
      series &&
      Number.isSafeInteger(film.season) &&
      Number.isSafeInteger(film.episode) &&
      film.season > 0 &&
      film.episode > 0
        ? "&traktSeason=" + film.season + "&traktEpisode=" + film.episode
        : "";
    const action = series ? "打开剧集" : "打开影片";
    return [
      {
        player: "EplayerX",
        action: episode ? "定位单集" : action,
        href: "eplayerx://tmdb-info/detail?id=" + target + episode,
      },
      {
        player: "Rex",
        action,
        href: "https://rexnow.tv/tmdb?id=" + target,
      },
      // CapyPlayer accepts a numeric TMDB search inside the app, not in its URL.
      {
        player: "CapyPlayer",
        action: "复制编号并打开",
        href: "com.feifeiduck.capyplayer://",
        query: String(tmdb),
      },
    ];
  }
  const links = [];
  if (/^tt\d+$/.test(imdb)) {
    links.push({
      player: "Rex",
      action: series ? "打开剧集" : "打开影片",
      href: "https://rexnow.tv/imdb?id=" + imdb,
    });
  }
  const title = film.zh?.trim() || film.title?.trim();
  if (title)
    links.push({
      player: "Rex",
      action: "搜索片名",
      href: "https://rexnow.tv/search?q=" + encodeURIComponent(title),
    });
  return links;
}

// Use the same native URI for clicks and copies, skipping the Rex landing page.
export function appLink(link) {
  return link.href.replace(/^https:\/\/rexnow\.tv\//, "rex://");
}

export function copyValue(link) {
  return link.query ?? appLink(link);
}

// Unavailable preferences (including legacy Infuse) fall back to the first option.
export function defaultLink(links, preferred) {
  return links.find((link) => link.player === preferred) || links[0];
}
