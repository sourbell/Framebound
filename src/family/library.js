import { blank, subjectDiary } from "../collection.js";
import { withDoubanLists } from "../doubanSync.js";
import { accountId } from "./account.js";

const personal = "afterimage.v1.personal";

export function libraryFor(input, store) {
  const account = accountId(input);
  const prefix = "framebound.family.v1:" + account + ":";
  function decode(value) {
    const data = JSON.parse(value ?? "null") ?? blank();
    if (data.account && data.account !== account)
      throw Error("当前账号与已保存的片库不符。");
    return data;
  }
  const settings = {
    getItem(key) {
      const value = store.getItem(prefix + key);
      if (key === personal) decode(value);
      return value;
    },
    setItem(key, value) {
      if (key === personal) decode(value);
      store.setItem(prefix + key, value);
    },
    removeItem(key) {
      if (key === "sync.draft.v1") store.removeItem(prefix + key);
    },
  };
  function read() {
    return decode(store.getItem(prefix + personal));
  }
  function accept(snapshot, index, allowRemoval = false) {
    if (snapshot.account !== account) throw Error("同步结果与当前账号不符。");
    const current = read();
    if (
      snapshot.state !== "done" ||
      !Array.isArray(snapshot.watched) ||
      !Array.isArray(snapshot.wishes) ||
      !Number.isSafeInteger(snapshot.at)
    )
      throw Error("同步结果不完整。");
    if (current.syncedAt >= snapshot.at) return current;
    const watched = new Set(snapshot.watched.map((row) => row.id));
    const all = new Set([...watched, ...snapshot.wishes.map((row) => row.id)]);
    if (all.size !== snapshot.wishes.length + snapshot.watched.length)
      throw Error("两份片单有重复条目，请稍后重试。");
    const removed = [
      ...current.synced.filter((row) => !watched.has(row.id)),
      ...current.syncedWishes.filter((row) => !all.has(row.id)),
    ];
    if (!allowRemoval && removed.length)
      throw Object.assign(
        Error("公开记录减少了 " + removed.length + " 条，原片库未更改。"),
        { removed },
      );
    const data = withDoubanLists(
      current,
      snapshot.watched,
      snapshot.wishes,
      account,
      index,
    );
    data.syncedAt = snapshot.at;
    data.unavailable = snapshot.unavailable;
    settings.setItem(personal, JSON.stringify(data));
    return data;
  }
  function saveNote(original, text) {
    const current = read();
    const row = current.synced.find((item) => item.id === original.id);
    const entry =
      row &&
      subjectDiary(current.local)(row).find((e) => e.key === original.key);
    if (
      !entry ||
      entry.note !== original.note ||
      entry.date !== original.date ||
      entry.source !== original.source
    )
      throw Error("观看记录已更新，请核对后重新打开札记。");
    const local = current.local.filter((e) => e.key !== entry.key);
    if (text.trim())
      local.unshift({ ...entry, note: text.trim(), created: Date.now() });
    settings.setItem(personal, JSON.stringify({ ...current, local }));
  }
  return { account, settings, read, accept, saveNote, prefix };
}
