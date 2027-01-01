// Only public catalogue coordinates can cross from Douban into the archive.
// A fragment stays out of the request to movie.douban.com.
export function parseImprint(hash) {
  const match =
    /^#subject\/([1-9]\d{0,11})\/(criterion|bfi-2022-critics|bfi-2022-directors|tspdt-1000|letterboxd-2026|diary)$/.exec(
      hash,
    );
  if (match) return { id: match[1], source: match[2] };
}
