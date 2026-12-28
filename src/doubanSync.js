import { filmKey } from "./collection.js";
import { subjectFor } from "./synopsis.js";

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

// Replace both Douban snapshots together, never the user's local diary.
export function withDoubanLists(data, watchedRows, wishRows, account) {
  if (!account || (data.account && data.account !== account))
    throw new Error("豆瓣账号发生变化，请重新确认后再同步。");
  const remoteWishes = new Set(wishRows.map((row) => row.id));
  return {
    ...data,
    account,
    syncedAt: Date.now(),
    synced: watchedRows,
    syncedWishes: wishRows,
    // Once a remote wish disappears, a future re-add is a fresh wish.
    dismissedWishes: (data.dismissedWishes ?? []).filter((item) =>
      item.id ? remoteWishes.has(item.id) : remoteWishes.size > 0,
    ),
  };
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
