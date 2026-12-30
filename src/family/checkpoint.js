// A short-lived draft is isolated from the accepted library. It never contains
// local annotations and is not copied from one account to another.
const checkpointKey = "sync.draft.v1";
const validFor = 6 * 60 * 60 * 1000;
export function getDraft(library) {
  try {
    const value = JSON.parse(library.settings.getItem(checkpointKey) || "null");
    if (
      value?.account === library.account &&
      value.since > Date.now() - validFor &&
      Array.isArray(value.pages)
    )
      return value;
    if (value) clearDraft(library);
  } catch {}
  return { account: library.account, since: Date.now(), pages: [] };
}
export function clearDraft(library) {
  try {
    library.settings.removeItem(checkpointKey);
  } catch {}
}
const fingerprint = (page) =>
  JSON.stringify([
    page.total,
    page.expected,
    page.next,
    page.split,
    page.omitted,
    page.films,
  ]);
export function pageDraft(library, read, interval = 4000) {
  const checkpoint = getDraft(library);
  const cached = new Map(
    checkpoint.pages.map((entry) => [entry.key, entry.data]),
  );
  // The first page of each group is always checked against the live list.
  // Any change invalidates the entire draft, not the last good library.
  let lastFetch = 0;
  const visited = [];
  function store() {
    try {
      library.settings.setItem(
        checkpointKey,
        JSON.stringify({ ...checkpoint, pages: visited }),
      );
    } catch {
      clearDraft(library);
    }
  }
  async function readPage(args) {
    const { account, list, category, start, signal } = args;
    if (account !== library.account) throw Error("片库账号不一致。");
    const key = [list, category || "all", start].join(":");
    const previous = cached.get(key);
    if (previous && start > 0) {
      visited.push({ key, data: previous });
      return previous;
    }
    const pending = lastFetch + interval - Date.now();
    if (pending > 0)
      await new Promise((resolve, reject) => {
        const quit = () => {
          clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", quit);
          resolve();
        }, pending);
        signal?.addEventListener("abort", quit, { once: true });
      });
    signal?.throwIfAborted();
    const data = await read(args);
    signal?.throwIfAborted();
    lastFetch = Date.now();
    if (previous && fingerprint(previous) !== fingerprint(data)) {
      clearDraft(library);
      if (visited.length) throw Error("片单有变动，已丢弃旧进度。请重新同步。");
      cached.clear();
    }
    visited.push({ key, data });
    if (!previous || !cached.has(key)) store();
    return data;
  }
  return { readPage };
}
