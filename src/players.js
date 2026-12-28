import { imdbId } from "./artwork.js";
import tmdbIds from "./tmdb-ids.json" with { type: "json" };

// These are provider IDs, never Criterion spines, still paths or Douban IDs.
export function playerLinks(film) {
  const imdb = film.imdb ?? imdbId(film);
  const tmdb = film.tmdb ?? tmdbIds[imdb];
  if (Number.isSafeInteger(tmdb) && tmdb > 0) {
    return [
      {
        player: "EplayerX",
        action: "打开影片",
        href: "eplayerx://tmdb-info/detail?id=" + tmdb + "&type=movie",
      },
      {
        player: "Rex",
        action: "打开影片",
        href: "https://rexnow.tv/tmdb?id=" + tmdb + "&type=movie",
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
      action: "打开影片",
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
