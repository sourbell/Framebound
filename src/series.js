import catalogue from "./tv-catalog.json" with { type: "json" };
import { day } from "./collection.js";

// The rank belongs to an appearance, not to the series. Some polls name only
// one season. An award edition is not a ranking, and may have multiple nominees.
export const lists = {
  bbc: {
    tab: "BBC 百佳",
    name: "BBC Culture",
    badge: "BBC",
    detail: "21 世纪百佳剧集 · 2021",
    url: "https://www.bbc.com/culture/article/20211015-the-100-greatest-tv-series-of-the-21st-century",
  },
  wga: {
    tab: "WGA 101",
    name: "美国编剧工会",
    badge: "WGA",
    detail: "最佳编剧剧集 101 · 2013",
    url: "https://www.wga.org/writers-room/101-best-lists/101-best-written-tv-series/list",
  },
  jp: {
    tab: "日剧学院赏",
    name: "日剧学院赏",
    badge: "学院赏",
    detail: "最佳作品 · 第 1–129 届",
    award: true,
    url: "https://thetv.jp/feature/drama-academy/archives/department/best-drama/",
  },
  kr: {
    tab: "百想艺术大赏",
    name: "百想艺术大赏",
    badge: "百想",
    detail: "最佳电视剧 · 获奖与提名 · 2005–2026",
    award: true,
    url: "https://www.baeksangawards.co.kr/en/awards/",
    reference: [
      "历年提名",
      "https://en.wikipedia.org/wiki/Baeksang_Arts_Award_for_Best_Drama",
    ],
  },
  imdb: {
    tab: "IMDb 250",
    name: "IMDb TV 250",
    badge: "IMDb",
    detail: "观众榜 · 非实时快照",
    url: "https://www.imdb.com/chart/toptv/",
    reference: [
      "快照来源",
      "https://github.com/mmdju/imdb-top250-api/blob/main/src/fallback-tv.json",
    ],
  },
  rs: {
    tab: "滚石单集",
    name: "Rolling Stone",
    badge: "滚石",
    detail: "百佳单集 · 2024",
    url: "https://au.rollingstone.com/tv/tv-lists/100-best-tv-episodes-of-all-time-list-66326/",
    reference: [
      "季集对照",
      "https://exame.com/pop/os-100-melhores-episodios-de-series-ja-feitos-segundo-a-rolling-stone/",
    ],
  },
  dft: {
    tab: "DFTV 500",
    name: "Damn Fine TV",
    badge: "DFTV",
    detail: "历代佳剧 500 · 独立榜单",
    url: "https://www.damnfinetv.org/top-500",
  },
};
const sourceOrder = Object.keys(lists);
export const regions = { GB: "英剧", US: "美剧", JP: "日剧", KR: "韩剧" };
const countries = {
  CA: "加拿大",
  AU: "澳大利亚",
  IE: "爱尔兰",
  DK: "丹麦",
  DE: "德国",
  SE: "瑞典",
  PL: "波兰",
  FR: "法国",
  IT: "意大利",
  ES: "西班牙",
  IN: "印度",
  TR: "土耳其",
  NZ: "新西兰",
  MX: "墨西哥",
  QA: "卡塔尔",
  RS: "塞尔维亚",
  SA: "沙特阿拉伯",
};
export const regionName = (show) =>
  regions[show.ct] || countries[show.ct] || show.ct;
const normalize = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, "");
const pad = (n) => String(n).padStart(2, "0");
export const localKey = (show, season) =>
  show.id + ":" + (show.legacySeasons && show.whole ? "whole" : season);
export const rowKey = (show, source) =>
  [show.id, source?.list, source?.rank].join(":");

export function includesSeason(show, source, n) {
  return (
    !source.season ||
    show.whole ||
    (n >= source.season && n <= (source.through || source.season))
  );
}

// An entry in viewing history is a season, not a poll result. Prefer its
// previous list, then use the same order as the shelf. Never claim a rank
// for a season that wasn't selected by any source.
export function sourceForSeason(show, n, preferred) {
  const eligible = show.sources.filter((s) => includesSeason(show, s, n));
  return eligible.find((s) => s.list === preferred) ?? eligible[0];
}

export function seasonName(show, n) {
  if (show.whole) return "整剧";
  if (show.labels?.[n - 1]) return show.labels[n - 1];
  const era = show.eras?.findLast(([start]) => start <= n);
  return era ? era[1] + " · S" + pad(n - era[0] + 1) : "S" + pad(n);
}
export function scopeName(show, source) {
  if (!source?.season) return "";
  if (source.through)
    return show.eras.find(([start]) => start === source.season)[1];
  const title = show.whole
    ? "S" + pad(source.season)
    : seasonName(show, source.season);
  return source.episode ? title + "E" + pad(source.episode) : title;
}
export function badge(show, source) {
  const { badge, award } = lists[source.list];
  const number = award
    ? "第 " + source.rank + " 届 " + (source.nominee ? "提名" : "获奖")
    : "#" + source.rank;
  return [badge, number, scopeName(show, source)].filter(Boolean).join(" ");
}
export function subjectLink(show, n, id = show.ids[n - 1]) {
  if (id) return "https://movie.douban.com/subject/" + id + "/";
  const term = [
    show.cn,
    show.ids.length === 1
      ? show.year
      : show.labels || show.eras
        ? seasonName(show, n)
        : "第 " + n + " 季",
  ].join(" ");
  return (
    "https://search.douban.com/movie/subject_search?search_text=" +
    encodeURIComponent(term)
  );
}

function aliasesFor(show, n) {
  const edition = Object.entries(show.editions ?? {}).findLast(
    ([start]) => Number(start) <= n,
  );
  const era = show.eras?.findLast(([start]) => start <= n);
  return [show.labels?.[n - 1], era?.[1], edition?.[1][1] || show.name]
    .filter(Boolean)
    .map(normalize);
}
function editionIndex(show) {
  if (!show.labels && !show.eras) return;
  return show.ids.map((_, i) => aliasesFor(show, i + 1));
}
export const shows = catalogue
  .map((s) => ({
    ...s,
    sources: [...s.sources].sort(
      (a, b) =>
        sourceOrder.indexOf(a.list) - sourceOrder.indexOf(b.list) ||
        (lists[a.list].award ? b.rank - a.rank : a.rank - b.rank),
    ),
    titles: editionIndex(s),
    search: normalize(
      [s.cn, s.name, s.native, s.year, s.genre, s.imdb].join(" "),
    ),
    listCount: new Set(s.sources.map((a) => a.list)).size,
  }))
  .sort((a, b) => b.year - a.year || a.cn.localeCompare(b.cn, "zh-CN"));

function entry(show, source) {
  return { show, source, key: rowKey(show, source) };
}
const allShows = shows.map((s) => entry(s));
const slots = new Map();
const owners = new Map();
const legacyShows = new Map();
let seasonNames;
const digits = "零一二三四五六七八九";
const ordinal = (n) =>
  n < 10
    ? digits[n]
    : (n >= 20 ? digits[Math.floor(n / 10)] : "") +
      "十" +
      (digits[n % 10] || "").replace("零", "");
for (const show of shows) {
  // The early shelf had empty season slots for a few whole-series subjects.
  // Keep existing local notes under their original keys, never as a review
  // of the whole subject. They remain editable through the journal only.
  if (show.legacySeasons)
    legacyShows.set(show.id, {
      ...show,
      whole: false,
      legacy: true,
      ids: Array(show.legacySeasons).fill(0),
    });
  show.ids.forEach((id, i) => {
    const key = localKey(show, i + 1);
    slots.set(key, { show, n: i + 1 });
    if (id) owners.set(String(id), key);
    for (const alias of show.subjectAliases?.[i + 1] ?? []) {
      owners.set(String(alias), key);
    }
  });
}

function lookupSeason(text) {
  if (!seasonNames) {
    seasonNames = new Map();
    for (const [key, { show, n }] of slots) {
      if (show.whole || show.eras || show.labels) continue;
      for (const name of new Set(
        [show.cn, show.name, show.native].filter(Boolean).map(normalize),
      )) {
        for (const suffix of [
          "第" + ordinal(n) + "季",
          "第" + n + "季",
          "season" + n,
          "s" + pad(n),
        ]) {
          const nameKey = name + suffix;
          if (!seasonNames.has(nameKey)) seasonNames.set(nameKey, []);
          seasonNames.get(nameKey).push(key);
        }
      }
    }
  }
  return seasonNames.get(text) ?? [];
}

// Exact title + explicit season, with no conflicting premiere year. These
// rows are *only* a shortcut to a manual comparison, never a binding.
function suggestedSeasons(data, claimed, overrides) {
  const result = new Set();
  for (const list of [data.synced, data.syncedWishes]) {
    for (const row of list ?? []) {
      if (!inputId(row.id) || claimed.has(String(row.id))) continue;
      const candidates = new Set();
      for (const name of [row.title, ...(row.aliases ?? [])].filter(Boolean)) {
        for (const key of lookupSeason(normalize(name))) {
          const { show, n } = slots.get(key);
          const year = n === 1 ? show.year : show.volumes?.[n]?.[0];
          if (
            row.year &&
            (row.year < show.year || (year && Number(row.year) !== year))
          )
            continue;
          candidates.add(key);
        }
      }
      const [key] = candidates;
      if (candidates.size === 1 && !overrides.has(key)) result.add(key);
    }
  }
  return result;
}

function inputId(value) {
  const raw = String(value).trim();
  if (/^[1-9]\d{4,13}$/.test(raw)) return raw;
  return /^https?:\/\/(?:movie\.douban\.com\/subject|m\.douban\.com\/movie\/subject)\/([1-9]\d{4,13})\/?(?:[?#].*)?$/i.exec(
    raw,
  )?.[1];
}

// A bad override or a future catalogue collision must never double-count a
// subject. A detached slot is intentionally different from a reset slot.
function bindings(data) {
  const result = new Map(),
    claimed = new Map(owners);
  for (const [key, value] of Object.entries(data.seriesBindings ?? {})) {
    if (!slots.has(key)) continue;
    if (value === null) {
      result.set(key, 0);
      continue;
    }
    const id = inputId(value);
    if (!id) continue;
    if (claimed.has(id) && claimed.get(id) !== key) {
      result.set(key, 0);
      continue;
    }
    claimed.set(id, key);
    result.set(key, Number(id));
  }
  return { result, claimed };
}
// An exact title explicitly naming a different season of this same show
// is not an eligible choice, even when an ID was pasted into the form.
function differentSeason(row, show, n) {
  if (!row || show.whole || show.eras || show.labels) return;
  const seasons = new Set();
  for (const name of [row.title, ...(row.aliases ?? [])].filter(Boolean)) {
    for (const key of lookupSeason(normalize(name))) {
      const slot = slots.get(key);
      if (slot.show.id === show.id) seasons.add(slot.n);
    }
  }
  if (seasons.size === 1 && !seasons.has(n)) return [...seasons][0];
}

export function bindSeason(data, show, n, value) {
  const key = localKey(show, n);
  if (!slots.has(key)) throw new Error("请重新选择剧集和季数。");
  const seriesBindings = { ...data.seriesBindings };
  if (value === undefined) delete seriesBindings[key];
  else if (value === null) seriesBindings[key] = null;
  else {
    const id = inputId(value);
    if (!id) throw new Error("请输入豆瓣电影条目链接或纯数字编号。");
    const owner = bindings(data).claimed.get(id);
    if (owner && owner !== key) {
      const other = slots.get(owner);
      throw new Error(
        "此编号已经关联《" +
          other.show.cn +
          "》" +
          seasonName(other.show, other.n) +
          "。",
      );
    }
    if (!owner) {
      const row =
        data.synced?.find((r) => String(r.id) === id) ??
        data.syncedWishes?.find((r) => String(r.id) === id);
      const other = differentSeason(row, show, n);
      if (other)
        throw new Error(
          "这条记录标注为 " + seasonName(show, other) + "，请先切换到对应季。",
        );
    }
    if (Number(id) === show.ids[n - 1] && !show.subjectAliases?.[n])
      delete seriesBindings[key];
    else seriesBindings[key] = id;
  }
  return { ...data, seriesBindings };
}

// Suggestions never change the library. Explicit confirmation is required even
// for a unique title, since remakes and same-named films are common.
export function matchCandidates(data, show, n, query) {
  const q = normalize(query);
  const keys = q
    ? [q]
    : [show.cn, show.name, show.native, ...(show.titles?.[n - 1] ?? [])]
        .filter(Boolean)
        .map(normalize);
  const { claimed } = bindings(data);
  const key = localKey(show, n);
  const digits = ordinal(n);
  const candidates = new Map();
  for (const [rows, wish] of [
    [data.synced, false],
    [data.syncedWishes, true],
  ]) {
    for (const row of rows ?? []) {
      const id = String(row.id);
      if (
        !inputId(id) ||
        candidates.has(id) ||
        (claimed.has(id) && claimed.get(id) !== key)
      )
        continue;
      const labels = [row.title, ...(row.aliases ?? [])]
        .filter(Boolean)
        .map(normalize);
      if (
        id !== q &&
        !labels.some((text) => keys.some((k) => text.includes(k)))
      )
        continue;
      const season = labels.some(
        (x) =>
          x.includes("第" + digits + "季") ||
          x.includes("第" + n + "季") ||
          x.endsWith("season" + n) ||
          x.endsWith("s" + pad(n)),
      );
      const precise = labels.some((x) => lookupSeason(x).includes(key));
      const year = n === 1 ? show.year : show.volumes?.[n]?.[0];
      const conflict = year && row.year && Number(row.year) !== year;
      const otherSeason = claimed.has(id)
        ? undefined
        : differentSeason(row, show, n);
      candidates.set(id, {
        id,
        otherSeason,
        title: row.title,
        year: row.year,
        wish,
        date: row.date,
        score: otherSeason
          ? -2
          : id === q
            ? 4
            : conflict
              ? -1
              : precise
                ? 3
                : season
                  ? 2
                  : 0,
      });
    }
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 8);
}
const byList = new Map(
  Object.entries(lists).map(([k, list]) => {
    const entries = allShows.flatMap(({ show }) =>
      show.sources.filter((a) => a.list === k).map((a) => entry(show, a)),
    );
    entries.sort(({ source: a }, { source: b }) =>
      list.award
        ? b.rank - a.rank || Number(!!a.nominee) - Number(!!b.nominee)
        : a.rank - b.rank,
    );
    return [k, entries];
  }),
);
// Each source contributes its next distinct show. The mixed shelf is a
// browsing order, not another ranking or a season-specific award.
function interleaveLists() {
  const queues = Array.from(byList.values(), (rows) => ({ rows, index: 0 }));
  const mixed = new Map();
  while (queues.some(({ rows, index }) => index < rows.length)) {
    for (const queue of queues) {
      while (queue.index < queue.rows.length) {
        const { show } = queue.rows[queue.index++];
        if (mixed.has(show.id)) continue;
        mixed.set(show.id, entry(show));
        break;
      }
    }
  }
  return [...mixed.values()];
}
const mixedShows = interleaveLists();
export const entriesFor = (list) =>
  list === "all" ? mixedShows : (byList.get(list) ?? allShows);
export function regionsFor(list) {
  const included = new Set(entriesFor(list).map(({ show }) => show.ct));
  return Object.fromEntries(
    Object.entries({ ...regions, ...countries }).filter(([id]) =>
      included.has(id),
    ),
  );
}
const ties = new Set();
for (const [list, rows] of byList) {
  if (lists[list].award) continue;
  for (let i = 1; i < rows.length; i++) {
    const rank = rows[i].source.rank;
    if (rank === rows[i - 1].source.rank) ties.add(list + ":" + rank);
  }
}
export const tiedRank = (source) => ties.has(source.list + ":" + source.rank);
export function sourceTitle(show, source) {
  if (!source) return;
  return [
    lists[source.list].name,
    badge(show, source),
    tiedRank(source) && "并列第 " + source.rank + " 名",
  ]
    .filter(Boolean)
    .join(" · ");
}
const newest = (a, b) => b.date.localeCompare(a.date);

function firstDate(row, local) {
  if (local?.date || row?.firstNote?.date)
    return local?.date || row.firstNote.date;
  // Douban's mark may have moved when a rewatch was posted. An impossible
  // initial date must not prevent a valid older rewatch from being restored.
  const date = row?.date || "";
  return row?.rewatches?.some((x) => x.date && x.date < date) ? "" : date;
}

// A short review carries date and text but no local UUID. Pair exact lines
// first, then date-only backups. An explicitly edited import keeps its source
// link, so editing text never manufactures another viewing on re-import.
function seasonEntries(row, local, repeats, slot) {
  const remote = (row?.rewatches ?? []).map((r, i) => ({
    key: "remote:" + row.id + ":" + i,
    date: r.date || "",
    note: r.note || "",
    repeat: true,
    synced: true,
  }));
  const entries = (repeats ?? []).map((r) => ({
    ...r,
    repeat: true,
    local: true,
  }));
  const available = new Set(remote);
  for (const match of [
    (a, b) => (a.note || "").trim().replace(/[\n\r]+/g, " ") === b.note,
    (a, b) => a.origin === b.key,
    (a, b) => !b.note,
  ]) {
    for (const e of entries) {
      if (e.synced) continue;
      const found = remote.find(
        (r) => available.has(r) && e.date === r.date && match(e, r),
      );
      if (!found) continue;
      e.synced = true;
      e.origin = found.key;
      available.delete(found);
    }
  }
  entries.reverse();
  entries.push(...available);
  if (local || row)
    entries.push({
      key: slot,
      repeat: false,
      synced: !!row,
      local: !!local,
      date: firstDate(row, local),
      note: local?.note ?? row?.firstNote?.note ?? "",
    });
  return entries.sort(newest);
}
export function viewingRows(entries) {
  return entries
    .filter((e) => e.date)
    .map(({ key, date, note, repeat }) => ({
      key,
      date,
      note,
      kind: repeat ? "重看" : "初看",
    }));
}
export function reviewTarget(data, record) {
  if (
    !data.account ||
    !record?.id ||
    !record.synced ||
    !record.entries.some((r) => r.date)
  )
    return;
  const id = String(record.id);
  const row = data.synced?.find((r) => String(r.id) === id);
  if (row && !row.rewatchInvalid) return id;
}
export function seasonRecord(data, show, n) {
  if (!show.legacy)
    return seriesLibrary(data).progress.get(show.id)?.seasons[n - 1];
  if (legacyShows.get(show.id) !== show || !Object.hasOwn(show.ids, n - 1))
    return;
  const key = localKey(show, n);
  const local = data.seriesNotes?.[key];
  const entries = seasonEntries(null, local, data.seriesRewatches?.[key], key);
  return {
    n,
    id: 0,
    entries,
    local,
    date: local?.date || "",
    seen: !!entries.length,
    synced: false,
  };
}
// The episode number is a local resume point, never a Douban collect mark.
// Episode counts can differ between releases; they are hints, not input caps.
export function episodeInfo(show, record) {
  const total = show.episodes?.[record.n];
  const split = !!show.splitEpisodes?.includes(record.n);
  const next =
    record.episode && (!total || record.episode < total)
      ? record.episode + 1
      : undefined;
  return { total, next, split };
}
export function saveEpisode(data, show, n, episode) {
  const key = localKey(show, n);
  if (
    !slots.has(key) ||
    !Number.isInteger(episode) ||
    episode < 0 ||
    episode > 9999
  )
    throw new Error("请输入 1 到 9999 之间的整数集数。");
  if (episode && seasonRecord(data, show, n).seen)
    throw new Error("本季已看，请使用追加重看。");
  const seriesProgress = { ...data.seriesProgress };
  if (!episode) delete seriesProgress[key];
  else seriesProgress[key] = { episode, updated: Date.now() };
  return { ...data, seriesProgress };
}
export function editViewing(data, show, n, entry, remove = false) {
  const slot = localKey(show, n);
  const record = seasonRecord(data, show, n);
  if (!record || (!slots.has(slot) && !record.seen))
    throw new Error("未找到这一季。");
  const { date, note = "", repeat, key } = entry;
  const original = record.entries.find((e) => e.key === key);
  const draft = { date, note: note.trim() };
  if (!remove) {
    const stamp = Date.parse(date);
    if (
      !(record.synced && !repeat && !date) &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(stamp) ||
        !new Date(stamp).toISOString().startsWith(date) ||
        date > day() ||
        date < "1888-01-01")
    )
      throw new Error("请检查观看日期，不能晚于今天。");
    if (draft.note.length > 1200) throw new Error("札记不能超过 1200 字。");
  }
  if (repeat) {
    if (!record.seen || (!remove && record.date && date < record.date))
      throw new Error("重看日期不能早于初看，请先核对初看记录。");
    if (!key || (original && !original.repeat))
      throw new Error("无法识别本次重看。");
    if (original?.synced && !remove && original.date !== date)
      throw new Error("这次重看已从豆瓣导入，日期不可更改。");
    const seriesRewatches = { ...data.seriesRewatches };
    const list = [...(seriesRewatches[slot] ?? [])];
    const index = list.findIndex((r) => r.key === key);
    if (remove) {
      if (index < 0) throw new Error("只能移除本机札记。");
      list.splice(index, 1);
    } else {
      const origin =
        original?.origin || (original?.synced ? original.key : undefined);
      list[index < 0 ? list.length : index] = {
        ...draft,
        key,
        ...(origin && { origin }),
      };
    }
    if (list.length) seriesRewatches[slot] = list;
    else delete seriesRewatches[slot];
    return { ...data, seriesRewatches };
  }
  const seriesNotes = { ...data.seriesNotes };
  if (remove) {
    if (!record.synced && record.entries.some((r) => r.repeat))
      throw new Error("请先移除本季的本机重看记录。");
    delete seriesNotes[slot];
  } else {
    if (record.entries.some((e) => e.repeat && e.date && date > e.date))
      throw new Error("初看日期不能晚于已有的重看记录。");
    seriesNotes[slot] = draft;
  }
  const updated = { ...data, seriesNotes };
  return !remove && data.seriesProgress?.[slot]
    ? saveEpisode(updated, show, n, 0)
    : updated;
}

function summarize(seasons) {
  const seen = seasons.filter((x) => x.seen).length;
  const unresolved = seasons.filter((x) => x.unresolved).length;
  const inProgress = seasons.reduce(
    (last, s) => (s.episode && (!last || s.updated > last.updated) ? s : last),
    undefined,
  );
  const firstMissing = seasons.find((s) => !s.seen && !s.unresolved);
  const gap =
    !!firstMissing && seasons.some((s) => s.seen && s.n > firstMissing.n);
  const recent = seasons.reduce(
    (last, s) => (s.latest > last ? s.latest : last),
    inProgress ? day(new Date(inProgress.updated)) : "",
  );
  return {
    seasons,
    seen,
    unresolved,
    gap,
    recent,
    firstMissing,
    inProgress,
    suggested: seasons.some((s) => s.suggested),
    remaining: seasons.length - seen - unresolved,
    done: seen === seasons.length,
    wish: seasons.some((x) => x.wish),
  };
}

// Never infer a match from a translated title, or from another season's ID.
// The personal archive is shared with films; a local season note stays outside
// both Douban lists and therefore survives a fresh import without uploading.
export function seriesLibrary(data) {
  const { result: overrides, claimed } = bindings(data);
  const candidates = suggestedSeasons(data, claimed, overrides);
  const watched = new Map(data.synced?.map((row) => [String(row.id), row]));
  const wished = new Map(
    data.syncedWishes?.map((row) => [String(row.id), row]),
  );
  const progress = new Map(),
    history = [];
  let matches = 0,
    suggestions = 0,
    wishMatches = 0,
    count = 0,
    complete = 0;
  for (const show of shows) {
    const seasons = show.ids.map((catalogId, i) => {
      const n = i + 1,
        key = localKey(show, n);
      // Some older subjects coexist with a newer entry for the very same
      // season. Prefer a watched record, then a wish, then the canonical ID.
      const aliases = show.subjectAliases?.[n];
      const ids = aliases && [catalogId, ...aliases];
      const id =
        overrides.get(key) ??
        ids?.find((x) => watched.has(String(x))) ??
        ids?.find((x) => wished.has(String(x))) ??
        catalogId;
      const row = id ? watched.get(String(id)) : undefined;
      const local = data.seriesNotes?.[key];
      const entries = seasonEntries(
        row,
        local,
        data.seriesRewatches?.[key],
        key,
      );
      const seen = entries.length > 0;
      const resume = !seen && data.seriesProgress?.[key];
      const wish = !seen && !!id && wished.has(String(id));
      const suggested = !row && !wish && candidates.has(key);
      if (suggested) suggestions++;
      const poster = row?.poster || (wish && wished.get(String(id))?.poster);
      if (row) matches++;
      if (wish) wishMatches++;
      const date = firstDate(row, local);
      const record = {
        n,
        id,
        suggested,
        ...(Number.isInteger(resume?.episode) &&
          resume.episode > 0 &&
          resume.episode <= 9999 &&
          Number.isFinite(resume.updated) &&
          resume.updated > 0 &&
          resume.updated <= 8.64e15 && {
            episode: resume.episode,
            updated: resume.updated,
          }),
        custom: overrides.has(key),
        unresolved: !id && !seen,
        seen,
        wish,
        local,
        synced: !!row,
        poster:
          typeof poster === "string" && /^\d{1,2}\/\d{5,14}$/.test(poster)
            ? poster
            : undefined,
        date,
        entries,
        latest: entries[0]?.date ?? "",
        note: local?.note ?? row?.firstNote?.note ?? "",
      };
      for (const e of entries)
        history.push({ ...e, show, n, poster: record.poster });
      return record;
    });
    const state = summarize(seasons);
    const old = legacyShows.get(show.id);
    if (old) {
      for (let n = 1; n <= old.ids.length; n++) {
        const key = localKey(old, n);
        if (!data.seriesNotes?.[key] && !data.seriesRewatches?.[key]) continue;
        for (const e of seasonRecord(data, old, n).entries) {
          history.push({ ...e, show: old, n });
          state.legacy = true;
          if (e.date > state.recent) state.recent = e.date;
        }
      }
    }
    if (state.seen || state.legacy) count++;
    if (state.done) complete++;
    progress.set(show.id, state);
  }
  history.sort(newest);
  return {
    progress,
    history,
    matches,
    wishMatches,
    count,
    complete,
    suggestions,
  };
}

// MergeJournal retains remote slots across imports. Save the first confirmed
// pairing so a later text edit elsewhere cannot manufacture another viewing.
// Clear resume points only for the exact seasons now marked as watched.
export function reconcileSeries(data) {
  const tracking = Object.keys(data.seriesProgress ?? {});
  const notes = Object.keys(data.seriesRewatches ?? {});
  if (!tracking.length && !notes.length) return data;
  const { progress } = seriesLibrary(data);
  const next = { ...data };
  if (tracking.length) next.seriesProgress = { ...data.seriesProgress };
  if (notes.length) next.seriesRewatches = { ...data.seriesRewatches };
  for (const key of new Set([...tracking, ...notes])) {
    const slot = slots.get(key);
    if (!slot) continue;
    const record = progress.get(slot.show.id).seasons[slot.n - 1];
    if (!record.synced) continue;
    if (next.seriesProgress) delete next.seriesProgress[key];
    if (!data.seriesRewatches?.[key]) continue;
    const linked = new Map(
      record.entries
        .filter((e) => e.repeat && e.local && e.synced)
        .map((e) => [e.key, e.origin]),
    );
    next.seriesRewatches[key] = data.seriesRewatches[key].map((e) =>
      linked.has(e.key) ? { ...e, origin: linked.get(e.key) } : e,
    );
  }
  return next;
}

// A list row may cover a subset: e.g. BBC #13 is Twin Peaks: The Return,
// not the original two seasons. Rolling Stone is a guide, not an episode log.
export function scopeOf({ show, source }, state) {
  if (!source?.season || show.whole) return state;
  const seasons = state.seasons.slice(
    source.season - 1,
    source.through || source.season,
  );
  return summarize(seasons);
}
function matchingEditions(show, q) {
  if (!q || !show.titles) return;
  const indices = show.titles.flatMap((titles, i) =>
    titles.some((name) => name.includes(q)) ? [i + 1] : [],
  );
  return indices.length && indices.length < show.ids.length
    ? indices
    : undefined;
}

export function nextSeason(row, state, status, query = "") {
  const { seasons, inProgress } = scopeOf(row, state);
  if (status === "review")
    return (seasons.find((s) => s.suggested) ?? seasons[0]).n;
  const editions = matchingEditions(row.show, normalize(query));
  if (editions && !status) {
    const matches = seasons.filter((s) => editions.includes(s.n));
    if (matches.length)
      return (
        matches.find((s) => s === inProgress) ??
        matches.find((s) => !s.seen) ??
        matches[0]
      ).n;
  }
  if (inProgress && !["wish", "seen", "unresolved", "gap"].includes(status))
    return inProgress.n;
  const target =
    status === "wish"
      ? seasons.find((s) => s.wish)
      : status === "seen"
        ? seasons.find((s) => s.seen)
        : status === "unresolved"
          ? seasons.find((s) => s.unresolved)
          : seasons.find((s) => !s.seen && !s.unresolved) ||
            seasons.find((s) => s.unresolved);
  return (target ?? seasons[0]).n;
}
export function filterSeries(
  library,
  {
    list,
    region,
    status,
    query = "",
    plan = false,
    sort = "",
    winnersOnly = false,
  },
) {
  const q = normalize(query);
  const number = query
    .trim()
    .match(lists[list]?.award ? /^(?:第\s*|#)?(\d{1,3})\s*届?$/ : /^#(\d+)$/);
  const awardYear = lists[list]?.award && /^\d{4}$/.test(q);
  const rows = entriesFor(list).filter((row) => {
    const { show, source } = row;
    if (region && region !== show.ct) return false;
    if (winnersOnly && source?.nominee) return false;
    const editions = matchingEditions(show, q);
    if (
      awardYear
        ? source.year !== Number(q)
        : number
          ? !(source
              ? source.rank === Number(number[1])
              : show.sources.some(
                  (a) => !lists[a.list].award && a.rank === Number(number[1]),
                ))
          : !editions && !show.search.includes(q)
    )
      return false;
    const state = scopeOf(row, library.progress.get(show.id));
    if (editions && !state.seasons.some((s) => editions.includes(s.n)))
      return false;
    if (plan && !state.inProgress && (!state.seen || !state.remaining))
      return false;
    // A whole-show mark doesn't say anything about the specific season
    // represented by an episode. Keep the show visible in the full guide.
    if (
      source?.episode &&
      show.whole &&
      ["seen", "unseen", "done", "watching"].includes(status)
    )
      return false;
    if (status === "watching") return !!state.inProgress;
    if (status === "review") return state.suggested;
    if (status === "seen") return !!state.seen || !!state.legacy;
    if (status === "unseen")
      return (
        !state.seen && !state.legacy && !state.unresolved && !state.inProgress
      );
    if (status === "unresolved") return !!state.unresolved;
    if (status === "gap") return state.gap;
    if (status === "one")
      return !!state.seen && state.remaining === 1 && !state.unresolved;
    if (status === "wish") return state.wish;
    if (status === "done") return state.done;
    if (status === "multi") return show.listCount > 1;
    if (status === "winner") return !source?.nominee;
    return true;
  });
  const get = (r) => scopeOf(r, library.progress.get(r.show.id));
  if (sort === "sources" && list === "all")
    rows.sort((a, b) => b.show.listCount - a.show.listCount);
  if (sort === "recent")
    rows.sort((a, b) => get(b).recent.localeCompare(get(a).recent));
  if (sort === "fewest")
    rows.sort(
      (a, b) =>
        get(a).remaining - get(b).remaining ||
        get(a).unresolved - get(b).unresolved ||
        get(b).recent.localeCompare(get(a).recent),
    );
  if (sort === "newest") rows.sort((a, b) => b.show.year - a.show.year);
  if (sort === "oldest") rows.sort((a, b) => a.show.year - b.show.year);
  return rows;
}

export function inHistoryList(row) {
  return row.item ? row.item.listCount > 0 : !!sourceForSeason(row.show, row.n);
}

export function filterHistory(
  history,
  { region, year, type, membership, query = "" },
) {
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  return history.filter((r) => {
    if (membership && inHistoryList(r) !== (membership === "listed"))
      return false;
    if (region && (r.show?.ct || r.item?.show?.ct || "unknown") !== region)
      return false;
    if (year && (r.date?.slice(0, 4) || "unknown") !== year) return false;
    if (
      (type === "notes" && !r.note && !r.otherNote) ||
      (type === "repeat" && !r.repeat) ||
      (type === "first" && r.repeat)
    )
      return false;
    if (!words.length) return true;
    // Never search a whole card's concatenated notes: a match belongs only
    // to the viewing on which the viewer wrote it.
    const text =
      (r.show?.search ?? "") +
      normalize(
        [
          r.item?.title,
          ...(r.item?.aliases ?? []),
          r.item?.id,
          r.show && seasonName(r.show, r.n),
          ...(r.show?.titles?.[r.n - 1] ?? []),
          r.note,
          r.otherNote,
          r.date,
        ].join(" "),
      );
    return words.every((w) => text.includes(w));
  });
}

export function tonight(
  library,
  current,
  random = Math.random,
  { exclude = [], familiarOnly = false } = {},
) {
  const choices = entriesFor("rs").filter((row) => row.show.id !== current);
  const familiar = (row) =>
    !row.show.whole && scopeOf(row, library.progress.get(row.show.id)).done;
  const pool = familiarOnly ? choices.filter(familiar) : choices;
  const used = new Set(exclude);
  const fresh = pool.filter((row) => !used.has(row.show.id));
  const round = fresh.length ? fresh : pool;
  const preferred = round.filter(familiar);
  const options = preferred.length ? preferred : round;
  return options[Math.floor(random() * options.length)];
}
