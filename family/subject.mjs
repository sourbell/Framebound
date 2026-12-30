const hanDigits = "零一二三四五六七八九";
function numeral(s) {
  if (/^\d+$/.test(s)) return Number(s);
  const [t, u] = s.split("十");
  if (u == null) return hanDigits.indexOf(s);
  return (t ? hanDigits.indexOf(t) : 1) * 10 + (u ? hanDigits.indexOf(u) : 0);
}
export const normal = (s) =>
  String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, "");
export function subject(row) {
  const medium = row?.medium;
  if (
    !["series", "film"].includes(medium) ||
    !row?.title?.trim() ||
    row.title.length > 200
  )
    throw Error("请选择电影或剧集并填写片名。");
  const names = new Set();
  const seasons = new Set();
  for (const [index, value] of [
    row.title,
    ...(Array.isArray(row.aliases) ? row.aliases.slice(0, 6) : []),
  ].entries()) {
    if (typeof value !== "string") continue;
    let name = value
      .slice(0, 200)
      .normalize("NFKC")
      .replace(/\((?:港|台|港译|台译|港\/台|短片)\)\s*$/, "")
      .trim();
    if (medium === "series")
      name = name
        .replace(
          /(?:第\s*([零一二三四五六七八九十\d]+)\s*季|(?:\bseason\s*|\bs)(\d{1,2}))\s*$/i,
          (_, a, b) => {
            // Regional aliases can describe an anthology as another show's sequel.
            if (index <= 1) seasons.add(numeral(a || b));
            return "";
          },
        )
        .trim();
    if (normal(name)) names.add(name);
  }
  if (!names.size) throw Error("片名无效。");
  const year = Number(row.year);
  const season = [...seasons][0] || 0;
  return {
    type: medium === "series" ? "tv" : "movie",
    names: [...names],
    year: Number.isInteger(year) && year > 1870 && year < 2150 ? year : 0,
    season: season > 0 && season <= 99 ? season : 0,
    uncertain: seasons.size > 1 || season < 0 || season > 99,
  };
}
export const searchParams = (query) => ({
  query,
  language: "zh-CN",
  include_adult: "false",
});
