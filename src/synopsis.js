import { filmKey } from "./collection.js";

// Only explicit film identities are safe for loading a public description.
// A manually corrected record must not bring a stale synopsis along with it.
export function subjectFor(film, matched, bindings = {}) {
  // A manual diary association must not turn a part or another version
  // into the synopsis or write target of a complete ranked film.
  if (
    film.kind === "set" ||
    (!film.douban && (film.doubanParts || film.doubanRelated || film.poll))
  )
    return;
  const key = filmKey(film);
  const explicit = matched.filter(
    (item) => filmKey(item) === key && bindings[item.id] === key,
  );
  if (explicit.length > 1) return;
  const id = explicit[0]?.id ?? film.douban;
  if (
    id &&
    /^[1-9]\d{0,13}$/.test(id) &&
    (bindings[id] == null || bindings[id] === key)
  )
    return String(id);
}

// Short preview only: skip parenthesised casting credits, not dates or plot.
// The full reader always shows the original text.
export function previewText(text) {
  return (
    text
      .replace(/[（(][^()（）\n]{1,100}?(?:饰演?|配音)\s*[）)]/gu, "")
      .replace(/\n+/g, " ")
      .trim() || text
  );
}

const cacheKey = "frame.synopses.v1";
const day = 86400000;
// A small, disposable cache separate from the library. Keep at most 80
// descriptions, even on a machine used to browse the entire catalogue.
export function createReader(lookup, storage, now = Date.now) {
  let entries = new Map(),
    pending,
    next = 0,
    blockedUntil = 0;
  try {
    entries = new Map(JSON.parse(storage?.getItem(cacheKey) || "[]"));
  } catch {
    // Private browsing or a damaged cache shouldn't prevent reading.
  }
  function peek(id) {
    const entry = entries.get(id);
    if (typeof entry?.text !== "string" || !Number.isFinite(entry.time)) return;
    return {
      text: entry.text,
      fresh: now() - entry.time < (entry.text ? 30 : 1) * day,
    };
  }
  async function read(id, signal) {
    while (true) {
      signal.throwIfAborted();
      const hit = peek(id);
      if (hit?.fresh) return hit.text;
      if (now() < blockedUntil)
        throw Object.assign(new Error(), { code: "blocked" });
      if (pending) {
        if (pending.id === id) return pending.job;
        await pending.job.catch(() => {});
        continue;
      }
      if (next > now()) {
        await new Promise((resolve) => setTimeout(resolve, next - now()));
        continue;
      }
      break;
    }
    // Only one page in flight. On quick shelf changes, discard queued
    // selections, but keep a valid response for a later return to the film.
    next = now() + 1800;
    const job = Promise.resolve()
      .then(() => lookup(id))
      .then((text) => {
        if (typeof text !== "string" || text.length > 12000) throw new Error();
        entries.delete(id);
        entries.set(id, { text, time: now() });
        while (entries.size > 80) entries.delete(entries.keys().next().value);
        try {
          storage?.setItem(cacheKey, JSON.stringify([...entries]));
        } catch {
          // Keep the in-memory cache when local storage is unavailable.
        }
        return text;
      })
      .catch((error) => {
        if (error.code === "blocked") blockedUntil = now() + 15 * 60000;
        throw error;
      })
      .finally(() => {
        pending = undefined;
      });
    pending = { id, job };
    return job;
  }
  return { peek, read };
}
