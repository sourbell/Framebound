import { filmKey, linkRewatches } from "./collection.js";
import { subjectFor } from "./synopsis.js";
import { reconcileSeries } from "./series.js";

// A read-only title/year match is not authority to change a Douban subject.
export function writeTarget(data, collection, film) {
  if (film.program || film.kind === "set") return;
  const key = filmKey(film);
  const matches = [...collection.matched, ...collection.matchedWishes];
  const id = subjectFor(film, matches, data.bindings);
  if (!id || matches.some((row) => filmKey(row) === key && row.id !== id))
    return;
  return id;
}

export function firstWatch(entry, seen, remove = false) {
  return !remove && !entry && !seen;
}

// Missing/truncated blocks and date-only backups are not deletion signals.
// A full note can change on a different browser. Keep local links and slots
// stable as we refresh the remote snapshot; local edits live separately.
function mergeJournal(previous, item) {
  if (!previous?.firstNote && !previous?.rewatches?.length) return item;
  // Compact backups omit type; an omitted field must not erase the old
  // category, nor should it prevent an exact same-day match by note.
  const firstNote = previous.firstNote
    ? { ...previous.firstNote, ...item.firstNote }
    : item.firstNote;
  const merged = [...(previous.rewatches ?? [])];
  const unmatched = [...merged];
  const incoming = item.rewatches ?? [];
  const additions = [];
  for (const row of incoming) {
    const i = unmatched.findIndex(
      (old) =>
        old.date === row.date &&
        old.note === row.note &&
        (!row.type || old.type === row.type),
    );
    if (i < 0) additions.push(row);
    else unmatched.splice(i, 1);
  }
  for (const row of additions) {
    const i = unmatched.findIndex((old) => old.date === row.date);
    if (i < 0) merged.push(row);
    else {
      const [old] = unmatched.splice(i, 1);
      if (row.note) merged[merged.indexOf(old)] = { ...old, ...row };
    }
  }
  return {
    ...item,
    ...(firstNote && { firstNote }),
    ...(merged.length && { rewatches: merged }),
    // A legacy block only told us about rewatches. The first dated note
    // can now resolve a backdated local viewing that the mark did not.
    localFirst:
      previous.localFirst === null &&
      firstNote?.date !== previous.firstNote?.date
        ? undefined
        : previous.localFirst,
  };
}

// Replace both Douban snapshots together, never the user's local diary.
export function withDoubanLists(
  data,
  watchedRows,
  wishRows,
  account,
  archiveIndex,
) {
  if (!account || (data.account && data.account !== account))
    throw new Error("豆瓣账号发生变化，请重新确认后再同步。");
  const remoteWishes = new Set(wishRows.map((row) => row.id));
  const previous = new Map(data.synced.map((row) => [row.id, row]));
  return reconcileSeries({
    ...data,
    account,
    syncedAt: Date.now(),
    synced: watchedRows.map((row) => {
      const item = mergeJournal(previous.get(row.id), row);
      return (item.firstNote || item.rewatches?.length) && archiveIndex
        ? linkRewatches(item, data, archiveIndex)
        : item;
    }),
    syncedWishes: wishRows,
    // Once a remote wish disappears, a future re-add is a fresh wish.
    dismissedWishes: (data.dismissedWishes ?? []).filter((item) =>
      item.id ? remoteWishes.has(item.id) : remoteWishes.size > 0,
    ),
  });
}

// Only local wishes live in data.wishes. A local-only removal must survive
// another import without deleting the corresponding row on Douban.
export function setWish(data, key, wanted, id) {
  const wishes = new Set(data.wishes);
  const dismissedWishes = (data.dismissedWishes ?? []).filter(
    (item) => item.key !== key && (!id || item.id !== id),
  );
  if (wanted) {
    wishes.add(key);
  } else {
    wishes.delete(key);
    if (id && data.syncedWishes?.some((item) => item.id === id))
      dismissedWishes.push({ id, key });
  }
  return { ...data, wishes: [...wishes], dismissedWishes };
}

// Call only for a confirmed, account-checked response. Successful wishes
// now belong to the remote snapshot, so a later remote removal is respected.
export function markSucceeded(
  data,
  { id, interest, key, recordKey, title, year },
) {
  if (!["wish", "unwish", "collect"].includes(interest) || !id) return data;
  const syncedWishes = (data.syncedWishes ?? []).filter((row) => row.id !== id);
  if (interest === "wish") {
    const original = data.syncedWishes?.find((row) => row.id === id);
    syncedWishes.unshift(original ?? { id, title, year, date: "" });
  }
  const next = {
    ...data,
    syncedWishes,
    wishes: data.wishes.filter((k) => k !== key),
    dismissedWishes: (data.dismissedWishes ?? []).filter(
      (item) => item.key !== key && item.id !== id,
    ),
  };
  if (
    interest === "collect" &&
    recordKey &&
    data.local.some(
      (r) => r.key === recordKey && filmKey(r) === key && !r.source,
    )
  ) {
    next.doubanRecords = { ...data.doubanRecords, [id]: recordKey };
  }
  return next;
}
