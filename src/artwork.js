import ids from "./backdrop-ids.json" with { type: "json" };
import movieIds from "./tmdb-ids.json" with { type: "json" };
import titleArt from "./title-art.json" with { type: "json" };
import pollArt from "./bfi-title-art.json" with { type: "json" };
import seriesIds from "./title-series.json" with { type: "json" };

// Match the film, not the position of the row or a translated title.
// Box sets have a separate Criterion ID namespace and no single film still.
function catalogIds(film) {
  if (film.memberKey) return film.imdb ? [film.imdb] : [];
  if (film.kind === "set") return [];
  const key = film.url?.match(
    /^https:\/\/www\.criterion\.com\/films\/(\d+)(?:-|$)/,
  )?.[1];
  return (!film.url && film.spine === 212 ? ids.spine212 : ids[key]) ?? [];
}

export function imdbId(film) {
  // This edition spans three films; the artwork refers to part one only.
  if (film.spine === 480) return;
  return catalogIds(film)[0];
}

// TMDB movies and TV series can share a numeric ID. Only title treatments
// use TV IDs; the movie-only player integrations must never receive them.
export function titleKey(film) {
  const id = imdbId(film);
  return seriesIds[id] ? "tv-" + seriesIds[id] : movieIds[id];
}

export function titleLogo(film) {
  const entry =
    film.poll?.logo ??
    (film.poll && !film.poll.cc
      ? pollArt[film.tmdb]
      : titleArt[titleKey(film)]);
  if (!entry) return;
  const [language, path, variant] = entry;
  const src = "https://image.tmdb.org/t/p/w500/" + path + ".png";
  return {
    language,
    alternateTitle: variant === "alias",
    src,
    srcSet: src + " 1x, " + src.replace("/w500/", "/w780/") + " 1.56x",
  };
}

export function backdrop(film) {
  const [id, still] = catalogIds(film);
  if (still) return "https://image.tmdb.org/t/p/w1280/" + still + ".jpg";
  if (id)
    return "https://images.metahub.space/background/medium/" + id + "/img";
}

// The collection feed uses the small portrait path. A medium-sized URL
// need not exist, even when the same public poster is available at 270px.
export function doubanPoster(path) {
  if (typeof path !== "string" || !/^\d{1,2}\/\d{5,14}$/.test(path)) return;
  const [host, id] = path.split("/");
  return (
    "https://img" +
    host +
    ".doubanio.com/view/photo/s_ratio_poster/public/p" +
    id +
    ".webp"
  );
}

export function thumbnail(cover) {
  if (
    !cover?.startsWith(
      "https://s3.amazonaws.com/criterion-production/films/",
    ) &&
    !cover?.startsWith("https://images.criterion.com/films/") &&
    !cover?.startsWith("https://images.criterion.com/product_images/")
  )
    return cover;
  return cover.replace(/_(original|large)\.jpg$/, "_small.jpg");
}

// A second host is only safe if it serves the exact same TMDB file.
export function alternate(src, kind) {
  if (src?.includes(".doubanio.com/view/photo/s_ratio_poster/"))
    return src.replace(/\.webp$/, ".jpg");
  if (src?.startsWith("https://image.tmdb.org/t/p/"))
    return src.replace(
      "https://image.tmdb.org/",
      "https://media.themoviedb.org/",
    );
  if (kind === "cover") return thumbnail(src) === src ? undefined : src;
}
