import { parseJournal } from "./reviewText.js";
const origin = "https://movie.douban.com";
const clean = (node) => node?.textContent?.replace(/\s+/g, " ").trim() || "";

function parseFilm(item, invalid, list) {
  const link = item.querySelector(".title a");
  const subject = new URL(link?.getAttribute("href") || "", origin);
  const id = /^\/subject\/([1-9]\d{0,13})\/?$/.exec(subject.pathname)?.[1];
  const date = clean(item.querySelector(".date")).match(
    /\b\d{4}-\d{2}-\d{2}\b/,
  )?.[0];
  const year = clean(item.querySelector(".intro")).match(
    /\b(?:18|19|20)\d{2}\b/,
  )?.[0];
  const names = clean(link)
    .split(/\s+\/\s+/)
    .map((name) => name.trim())
    .filter(Boolean);
  const title = names.shift();
  if (subject.origin !== origin || !id || !title) throw new Error(invalid);
  // Some restricted titles retain an ID but have no date. Keep the row so
  // pagination, the final count and subsequent manual matching stay intact.
  const film = { id, title, date: date ?? "", aliases: names };
  if (year) film.year = Number(year);
  // The grid may omit the medium. Do not guess from the movie.douban.com
  // domain (it also hosts TV), or fetch a subject page for every record.
  const medium = item.getAttribute("data-type");
  if (medium === "tv") film.medium = "series";
  if (medium === "movie") film.medium = "film";
  if (list === "collect") {
    const stars = item.querySelector(
      "span.rating1-t, span.rating2-t, span.rating3-t, span.rating4-t, span.rating5-t",
    );
    const rating = stars?.className.match(
      /(?:^|\s)rating([1-5])-t(?:\s|$)/,
    )?.[1];
    if (rating) film.myRating = Number(rating);
  }
  // A collection page can carry a fresher season poster than the bundled
  // index. Only retain a public image identifier, never arbitrary HTML,
  // remote URLs, query strings or user avatars.
  const poster = item.querySelector(".pic img");
  for (const attr of ["data-original", "data-src", "src"]) {
    const photo = poster
      ?.getAttribute(attr)
      ?.match(
        /^https:\/\/img(\d{1,2})\.doubanio\.com\/view\/photo\/[sml]_ratio_poster\/public\/p(\d{5,14})\.(?:webp|jpg)(?:\?[^#]*)?$/,
      );
    if (photo) {
      film.poster = photo[1] + "/" + photo[2];
      break;
    }
  }
  const comment = list === "collect" && item.querySelector(".comment");
  if (comment) {
    // Keep line boundaries, including on pages that render a newline as
    // <br> followed by a literal newline. Decode entities only via the DOM.
    for (const br of comment.querySelectorAll("br")) {
      br.replaceWith(/^[\r\n]/.test(br.nextSibling?.nodeValue) ? "" : "\n");
    }
    const journal = parseJournal(comment.textContent);
    if (journal === null) film.rewatchInvalid = true;
    if (journal?.firstNote) film.firstNote = journal.firstNote;
    if (journal?.rewatches.length) film.rewatches = journal.rewatches;
  }
  return film;
}

// Transport and account checks belong to each caller. Only parse the page
// once it has been confirmed as the requested collection.
export function parseListPage({
  doc,
  url,
  path,
  list,
  start,
  category,
  invalid,
  publicView = false,
}) {
  const grid =
    doc.querySelector(".grid-view") || doc.querySelector("#content .article");
  const films = Array.from(grid?.querySelectorAll(".item") || [], (item) =>
    parseFilm(item, invalid, list),
  );
  const count = clean(doc.querySelector("h1")).match(
    /[（(]\s*([\d,]+)\s*[)）]\s*$/,
  );
  const expected = count ? Number(count[1].replaceAll(",", "")) : undefined;
  const types = Array.from(doc.querySelectorAll(".tabs-more")).find((group) =>
    clean(group.querySelector(".gray")).startsWith("影片类型"),
  );
  const selected = clean(types?.querySelector(".lnk-tab-more"));
  const split =
    !category &&
    !start &&
    expected > 0 &&
    selected === "全部" &&
    ["movie", "tv"].every((id) =>
      Array.from(types.querySelectorAll(".tabs-more-list a")).some((link) => {
        const target = new URL(link.getAttribute("href"), url);
        return (
          target.origin === origin &&
          target.pathname === path &&
          target.searchParams.get("type") === id
        );
      }),
    );
  if (category) {
    if (
      selected !== (category === "movie" ? "电影" : "电视") ||
      url.searchParams.get("type") !== category ||
      expected == null
    )
      throw new Error("豆瓣影片类型未能核对，未替换本地记录。");
    for (const film of films)
      film.medium = category === "movie" ? "film" : "series";
  }
  if (!films.length && (start || expected !== 0)) {
    throw new Error(invalid);
  }
  const total =
    Number(
      doc
        .querySelector(".paginator .thispage")
        ?.getAttribute("data-total-page"),
    ) || undefined;
  const link = doc.querySelector(".paginator .next a");
  // Anonymous pages can omit subjects while advancing by all 15 slots.
  // Only accept the gap if the active page, page count and cursor agree.
  const current = Number(clean(doc.querySelector(".paginator .thispage")));
  const numbered =
    publicView &&
    total > 1 &&
    total === Math.ceil(expected / 15) &&
    start % 15 === 0 &&
    current === start / 15 + 1 &&
    current <= total &&
    !!link === current < total;
  if (publicView && total > 1 && !numbered) throw Error(invalid);
  const slots = numbered ? Math.min(15, expected - start) : films.length;
  if (slots < films.length) throw Error(invalid);
  let next = null;
  if (link) {
    const nextURL = new URL(link.getAttribute("href"), url);
    next = Number(nextURL.searchParams.get("start"));
    if (
      nextURL.origin !== origin ||
      nextURL.pathname.replace(/\/$/, "") !== path ||
      (category && nextURL.searchParams.get("type") !== category) ||
      !Number.isSafeInteger(next) ||
      next !== start + slots
    )
      throw new Error(invalid);
  }
  // Do not replace a large local library with the first page if the site's
  // pagination markup changes or its response is interrupted.
  if (next == null && expected != null && start + slots !== expected) {
    throw new Error("豆瓣记录不完整，未替换本地记录。");
  }
  return {
    films,
    next,
    total,
    split,
    expected,
    ...(publicView && { omitted: slots - films.length }),
  };
}
