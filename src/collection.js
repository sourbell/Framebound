export const pad = (n) => String(n).padStart(4, "0");
export const stamp = (date) => date?.replaceAll("-", ".") || "日期未知";
export const day = (now = new Date()) =>
  new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const group = (spine) => Math.floor((spine - 1) / 100);
// A BFI ranking is a label, never a key. Keep every tie on the same shelf.
export const shelfGroup = (f) =>
  f.poll ? Math.floor((f.poll.rank - 1) / 50) : group(f.spine);
export const rankLabel = (row) =>
  (row.tied ? "并列" : "") + "第 " + row.rank + " 名";
export const rankNumber = (row) =>
  (row.tied ? "=" : "") + String(row.rank).padStart(2, "0");
export function rangeLabel(range, last, ranked) {
  if (ranked) return range * 50 + 1 + " — " + (range + 1) * 50 + " 名";
  return pad(range * 100 + 1) + " — " + pad(Math.min((range + 1) * 100, last));
}
// Step through the actual editions, including across shelves and tied ranks.
export function adjacentSpine(catalog, selected, direction) {
  const i = catalog.findIndex((f) => filmKey(f) === selected);
  const next = i < 0 ? undefined : catalog[i + direction];
  return next && filmKey(next);
}
export function rangeSelection(catalog, history, range, previous) {
  const films = catalog.filter((f) => shelfGroup(f) === range);
  if (films.some((f) => filmKey(f) === previous)) return previous;
  const film = films.find((f) => history.has(filmKey(f))) ?? films[0];
  return film && filmKey(film);
}
export const label = (film) => film.zh || film.title;
export const normalize = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]/gu, "");
export const recentFirst = (a, b) =>
  b.date.localeCompare(a.date) ||
  Number(a.source === "豆瓣") - Number(b.source === "豆瓣") ||
  (b.created || 0) - (a.created || 0) ||
  Number(b.source === "豆瓣短评") - Number(a.source === "豆瓣短评");
export const blank = () => ({
  local: [],
  wishes: [],
  synced: [],
  syncedWishes: [],
  bindings: {},
});
export const atlasSamples = [
  103, 109, 113, 118, 125, 129, 133, 139, 143, 147, 155, 161, 168, 174, 180,
  188, 197,
];

const memories = [
  ["2026-06-28", "声音", "楼梯间的高跟鞋声"],
  ["2025-12-04", "一句话", "他们终于走到了同一条街上，还是错过了。"],
  ["2025-04-09", "颜色", "路灯下的琥珀色"],
  ["2024-08-13", "一件东西", "那只装着热面的保温壶"],
  ["2023-06-02", "一句话", "第一次注意到，镜头总在门外。"],
  ["2022-02-14", "声音", "收音机里断断续续的歌声"],
  ["2020-09-29", "颜色", "暗红的窗帘"],
  ["2019-07-03", "一句话", "原来有那么多话只能留在心里。"],
  ["2017-01-22", "一件东西", "一张没用上的船票"],
  ["2015-11-06", "声音", "雨一直没有停"],
  ["2013-08-17", "一句话", "散场后，想再看一遍。"],
];

export function sample(catalog) {
  const pool = catalog
    .filter(
      (f) => f.spine > 2 && group(f.spine) !== 1 && !f.kind && !f.releaseDate,
    )
    .sort(
      (a, b) =>
        Math.sin(a.spine * 129.003 + a.spine ** 2) -
        Math.sin(b.spine * 129.003 + b.spine ** 2),
    );
  const watched = new Set([2, ...atlasSamples, 73, 453, 701, 879]);
  const allowed = new Set(catalog.map((f) => f.spine));
  for (const n of watched) if (!allowed.has(n)) watched.delete(n);
  for (const f of pool) {
    if (watched.size >= 156) break;
    watched.add(f.spine);
  }
  const local = memories.map(([date, type, note], i) => ({
    spine: 147,
    date,
    type,
    note,
    key: "m" + i,
  }));
  for (const n of watched) {
    if (n === 147) continue;
    const date =
      n === 2
        ? "2023-07-24"
        : day(
            new Date(
              Math.max(
                2018 + (n % 8),
                Math.min(2025, catalog[n - 1]?.year || 0),
              ),
              (n * 5 + Math.floor(n / 8)) % 12,
              (n % 28) + 1,
            ),
          );
    local.push({ spine: n, date, key: "s" + n });
  }
  return {
    ...blank(),
    local,
    wishes: pool
      .filter((f) => !watched.has(f.spine))
      .slice(0, 10)
      .map((f) => f.spine),
  };
}

// Use a stable work identity, not a position in a box. The same short can
// appear on several releases and its metadata may be enriched later.
export const filmKey = (film) =>
  film.spine ?? film.memberKey ?? "work:" + film.year + ":" + film.title;
export const filmRef = (film) =>
  film.memberKey
    ? { memberKey: film.memberKey, parentSpine: film.parentSpine }
    : { spine: film.spine };
export const filmFor = (index, entry) =>
  entry.memberKey
    ? index.members.get(entry.memberKey)
    : index.byNumber.get(entry.spine);

// A slip belongs to the work, not a poll rank or a particular viewing.
export function setRewatchSlip(data, key, text) {
  const rewatchSlips = { ...data.rewatchSlips };
  if (text.trim()) rewatchSlips[key] = text.trim();
  else delete rewatchSlips[key];
  return { ...data, rewatchSlips };
}

export function editionLabel(film) {
  const edition = film.parentSpine
    ? "套内单片 · SPINE #" + pad(film.parentSpine)
    : film.spine
      ? "SPINE #" + pad(film.spine)
      : "";
  const poll = film.poll;
  return poll
    ? [poll.label + " · " + rankLabel(poll), edition]
        .filter(Boolean)
        .join("  /  ")
    : edition;
}

export function indexCatalog(catalog, individualWorks = []) {
  const byNumber = new Map(),
    members = new Map(),
    byName = new Map(),
    byId = new Map();
  function add(film) {
    if (film.douban) byId.set(String(film.douban), film);
    for (const raw of [film.title, film.zh, ...(film.aliases || [])]) {
      const name = normalize(raw);
      if (!name) continue;
      if (!byName.has(name)) byName.set(name, new Set());
      byName.get(name).add(film);
    }
  }
  for (const film of catalog) {
    byNumber.set(film.spine, film);
    if (!film.program && film.kind !== "set") add(film);
    for (const part of film.program || []) {
      if (part.spine) continue;
      const memberKey = filmKey(part);
      const existing = members.get(memberKey);
      if (
        !existing ||
        byNumber.get(existing.parentSpine).program.length > film.program.length
      )
        members.set(memberKey, { ...part, memberKey, parentSpine: film.spine });
    }
  }
  for (const film of individualWorks) members.set(film.memberKey, film);
  for (const part of members.values()) add(part);
  return { byNumber, members, byId, byName };
}

// A conflicting subject ID wins over an ambiguous translated title. Never fuzzy-merge.
export function match(item, index) {
  if (item.id && index.byId.has(item.id)) return index.byId.get(item.id);
  const candidates = new Set();
  for (const text of [item.title, ...(item.aliases || [])]) {
    for (const film of index.byName.get(normalize(text)) || []) {
      // A poll work without a verified subject can be a multi-part film.
      // A matching alias on just one instalment is not a viewing of the whole.
      if (
        (film.poll || film.doubanParts || film.doubanRelated) &&
        !film.douban &&
        item.id
      )
        continue;
      if (item.id && film.douban && String(film.douban) !== item.id) continue;
      if (item.year && film.year && Number(item.year) !== Number(film.year))
        continue;
      if (!item.year && !item.id) continue;
      candidates.add(film);
    }
  }
  return candidates.size === 1 && item.year ? [...candidates][0] : null;
}

function matchedFilm(item, data, index) {
  const override = data.bindings[item.id];
  return override == null
    ? match(item, index)
    : (index.members.get(override) ?? index.byNumber.get(override));
}

const firstDate = (item) => item.firstNote?.date || item.date || "";
// Compact reviews do not carry a category. Default only when displaying a
// note: treating the missing value as an explicit type during import would
// prevent a match against an older, categorised note on the same day.
const noteType = (row) => row.type ?? (row.note ? "一句话" : undefined);

function sameNote(local, row) {
  return row.note
    ? (!row.type || !local.type || local.type === row.type) &&
        local.note?.trim().replace(/[\n\r]+/g, " ") === row.note
    : !local.note;
}

// Resolve a backup once, at import, against the whole archive (all four
// lists). null means it was a distinct viewing, not a future local edit.
export function linkRewatches(item, data, index) {
  const film = matchedFilm(item, data, index);
  if (!film) return item;
  const candidates = data.local.filter(
    (r) => !r.source && filmKey(r) === filmKey(film),
  );
  const date = firstDate(item);
  const rewatches = (item.rewatches ?? []).map((r) => ({ ...r }));
  const used = new Set(rewatches.map((r) => r.localKey));
  let first = data.doubanRecords?.[item.id] ?? item.localFirst;
  if (first === undefined) {
    const sameDate = candidates.filter(
      (r) => r.date === date && !used.has(r.key),
    );
    const repeats = rewatches.filter(
      (r) => r.date === date && r.localKey === undefined,
    );
    const exact =
      item.firstNote?.note &&
      !repeats.some((r) => sameNote(r, item.firstNote)) &&
      sameDate.findLast((r) => sameNote(r, item.firstNote));
    first =
      exact?.key ??
      (sameDate.length > repeats.length ? sameDate.at(-1).key : null);
  }
  used.add(first);
  const available = candidates.filter((r) => !used.has(r.key));
  // Consume exact matches before matching private edits or date-only rows.
  for (const exact of [true, false]) {
    for (const row of rewatches) {
      if (row.localKey !== undefined) continue;
      const i = available.findIndex(
        (r) => r.date === row.date && (!exact || sameNote(r, row)),
      );
      if (i >= 0) row.localKey = available.splice(i, 1)[0].key;
      else if (!exact) row.localKey = null;
    }
  }
  return { ...item, localFirst: first, ...(rewatches.length && { rewatches }) };
}

// Display a remote note on a previously date-only local watch without
// mutating the diary or turning the watch into a second, read-only entry.
function fillLocalNote(records, at, row) {
  const local = records[at];
  if (row?.note && !local.note && !local.noteCleared && !local.source) {
    records[at] = {
      ...local,
      note: row.note,
      type: local.type ?? noteType(row),
      fromReview: true,
    };
  }
}

function restoreRewatches(item, film, records, edits) {
  const occurrences = new Map();
  for (const row of item.rewatches ?? []) {
    const slot = occurrences.get(row.date) ?? 0;
    occurrences.set(row.date, slot + 1);
    if (row.localKey) {
      const at = records.findIndex(
        (r) => r.key === row.localKey && filmKey(r) === filmKey(film),
      );
      if (at >= 0) {
        fillLocalNote(records, at, row);
        continue;
      }
    }
    const key = "db-rewatch:" + item.id + ":" + row.date + ":" + slot;
    const detail = edits.get(key) ?? row;
    records.push({
      ...filmRef(film),
      key,
      id: item.id,
      source: "豆瓣短评",
      date: row.date,
      type: noteType(detail),
      note: detail.note,
    });
  }
}

// A subject can lose its shelf binding without losing its private note.
// Use the same remote rewatch keys as the ranked diary, but no shelf ID.
export function subjectDiary(local) {
  const attached = new Map(
    local.filter((e) => e.source === "豆瓣").map((e) => [e.id, e]),
  );
  const edits = new Map(
    local.filter((e) => e.source === "豆瓣短评").map((e) => [e.key, e]),
  );
  return (item) => {
    const entries = [
      {
        key: "db" + item.id,
        id: item.id,
        source: "豆瓣",
        date: firstDate(item),
        note: (attached.get(item.id) ?? item.firstNote)?.note,
      },
    ];
    restoreRewatches(item, {}, entries, edits);
    return entries.sort(recentFirst);
  };
}

export function library(data, index) {
  // Notes on an imported viewing follow its subject when a manual binding is corrected.
  // They are not extra viewings, even when the same collection is imported again.
  const attached = new Map(
    data.local.filter((e) => e.source === "豆瓣").map((e) => [e.id, e]),
  );
  const edits = new Map(
    data.local.filter((e) => e.source === "豆瓣短评").map((e) => [e.key, e]),
  );
  const records = data.local.filter((e) => !e.source && filmFor(index, e));
  const linkedFirsts = new Set();
  const unmapped = [],
    matched = [];
  for (const item of data.synced) {
    const film = matchedFilm(item, data, index);
    if (!film) {
      unmapped.push(item);
      continue;
    }
    matched.push({ ...item, ...filmRef(film) });
    const detail = attached.get(item.id) ?? item.firstNote;
    const date = firstDate(item);
    // A backdated first viewing and its later Douban mark are one event.
    // Keep the editable local row, even if its date or note has changed.
    const linked = data.doubanRecords?.[item.id] ?? item.localFirst;
    const first = records.findIndex(
      (r) =>
        filmKey(r) === filmKey(film) &&
        ((item.localFirst === undefined && r.date === date) ||
          (linked && r.key === linked)),
    );
    if (first >= 0) {
      if (item.firstNote) {
        fillLocalNote(records, first, item.firstNote);
        linkedFirsts.add(records[first]);
      }
    } else {
      records.push({
        ...(detail && {
          note: detail.note,
          type: noteType(detail),
          created: detail.created,
        }),
        key: "db" + item.id,
        id: item.id,
        source: "豆瓣",
        ...(item.firstNote && { fromReview: true }),
        ...(!date && item.rewatches?.length && { undatedFirst: true }),
        ...filmRef(film),
        date,
      });
    }
    restoreRewatches(item, film, records, edits);
  }
  // A manually recorded first watch may have a creation timestamp while
  // its same-day rewatch from another browser has only a calendar date.
  records.sort(
    (a, b) =>
      (a.date === b.date &&
        Number(linkedFirsts.has(a)) - Number(linkedFirsts.has(b))) ||
      recentFirst(a, b),
  );
  const history = new Map(),
    memberHistory = new Map();
  for (const e of records) {
    const target = e.memberKey ? memberHistory : history;
    const key = filmKey(e);
    if (!target.has(key)) target.set(key, []);
    target.get(key).push(e);
  }
  const matchedWishes = [],
    unmappedWishes = [];
  const wishes = new Set(
    data.wishes.filter(
      (key) => index.byNumber.has(key) || index.members.has(key),
    ),
  );
  for (const item of data.syncedWishes ?? []) {
    const film = matchedFilm(item, data, index);
    if (!film) {
      unmappedWishes.push(item);
      continue;
    }
    matchedWishes.push({ ...item, ...filmRef(film) });
    const key = filmKey(film);
    if (
      !data.dismissedWishes?.some((d) =>
        d.id ? d.id === item.id : d.key === key,
      )
    )
      wishes.add(key);
  }
  // Viewing wins even if the source changed between reading the two lists.
  for (const entry of records) wishes.delete(filmKey(entry));
  return {
    history,
    memberHistory,
    records,
    unmapped,
    matched,
    wishes: [...wishes],
    matchedWishes,
    unmappedWishes,
  };
}

export function memberViewing(member, collection, month = "") {
  const target = member.spine ? collection.history : collection.memberHistory;
  return target.get(filmKey(member))?.find((e) => e.date.startsWith(month));
}

export function matchingMembers(program, text) {
  const query = normalize(text);
  if (!query) return [];
  const exact = [],
    partial = [];
  for (const member of program) {
    const names = [member.title, member.zh, ...(member.aliases || [])].map(
      normalize,
    );
    if (names.includes(query)) exact.push(member);
    else if (
      String(member.year) === query ||
      names.some((name) => name.includes(query))
    )
      partial.push(member);
  }
  // A complete title like "Infernal Affairs II" should not surface III.
  return exact.length ? exact : partial;
}

// Prefer opening a standalone title with Enter, before its enclosing set.
export function searchCatalog(rows, query) {
  if (!query.trim()) return rows;
  const direct = [],
    included = [];
  for (const film of rows) {
    if (findFilm(film, query)) direct.push(film);
    else if (
      !/^#?\d+$/.test(query.trim()) &&
      film.program &&
      matchingMembers(film.program, query).length
    )
      included.push(film);
  }
  return direct.concat(included);
}

export function findFilm(film, text) {
  if (!text.trim()) return true;
  if (/^#?\d+$/.test(text.trim()))
    return (
      film.spine === Number(text.trim().replace("#", "")) ||
      String(film.year) === text.trim() ||
      film.title === text.trim()
    );
  return [film.title, film.zh, film.director, ...(film.aliases || [])].some(
    (s) => normalize(s).includes(normalize(text)),
  );
}

export function importRows(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("请使用 JSON 格式的观影记录。");
  }
  if (!Array.isArray(raw) || !raw.length) throw new Error("没有找到观影记录。");
  const rows = new Map();
  for (const [i, row] of raw.entries()) {
    const id = String(row?.id || "");
    const date = String(row?.date || "").replaceAll(".", "-");
    const title = String(row?.title || "").trim();
    if (
      !/^\d{1,14}$/.test(id) ||
      !title ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date > day()
    )
      throw new Error(
        "请检查第 " + (i + 1) + " 条的豆瓣编号、片名和观看日期。",
      );
    rows.set(id, { id, title, date, year: Number(row.year) || undefined });
  }
  return [...rows.values()];
}
