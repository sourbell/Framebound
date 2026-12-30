import { withOwner } from "./cloud.js";
import { isPath } from "./art.js";
export { isPath } from "./art.js";
// A cover is metadata, never part of the user's viewing history. Only a
// whitelisted projection crosses the network. No IDs, stars, dates or notes.
export function lookupFields(item) {
  return {
    title: item.title,
    year: item.year,
    aliases: item.aliases || [],
    medium: item.kind || item.medium,
  };
}

export const artUrl = (path) => (isPath(path) ? "/api/art" + path : undefined);
export async function posterRequest(payload, signal) {
  const res = await fetch("/api/posters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(withOwner(payload)),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(35000)])
      : AbortSignal.timeout(35000),
  });
  if (!res.headers.get("Content-Type")?.includes("application/json"))
    throw Error("海报服务已断开，请刷新页面。");
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(Error(data.error || "暂时无法获取海报。"), {
      retryAfter: data.retryAfter,
      status: res.status,
    });
  return data;
}
export const posterKey = (row) => "poster.v2:" + (row.id || row.key);
const valid = (value, fields) =>
  value &&
  value.medium === fields.medium &&
  (value.manual ||
    (value.title === fields.title &&
      value.year === fields.year &&
      (value.checked ||
        Date.now() - value.at < (value.path ? 30 : 7) * 86400000)));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function posterStore(settings, request = posterRequest) {
  const saved = new Map(),
    subscribers = new Map(),
    queue = new Map(),
    running = new Set();
  let workers = 0,
    pauseUntil = 0;
  function current(row) {
    const key = posterKey(row);
    if (!saved.has(key)) {
      let value = null;
      try {
        value = JSON.parse(settings.getItem(key) || "null");
      } catch {}
      saved.set(key, value);
    }
    const value = saved.get(key);
    return valid(value, lookupFields(row)) ? value : null;
  }
  function publish(row, value, { manual = false, force = false } = {}) {
    const key = posterKey(row);
    const previous = current(row);
    if (!force && previous?.manual) return;
    const fallback = previous?.manual ? previous.fallback : previous;
    const { title, year, medium } = lookupFields(row);
    const data = {
      title,
      year,
      medium,
      at: value.at || Date.now(),
      manual,
      state: value.state,
      path: isPath(value.path) ? value.path : undefined,
      id: value.id,
      type: value.type,
      season: value.season,
      checked: !!value.checked,
      special: !!value.special,
      fallback: manual && fallback?.state === "found" ? fallback : undefined,
    };
    if (data.state !== "error") {
      try {
        settings.setItem(key, JSON.stringify(data));
      } catch {
        if (manual || force) throw Error("本机空间不足，请腾出空间后再试。");
      }
    }
    saved.set(key, data);
    subscribers.get(key)?.forEach((notify) => notify());
  }
  function observe(row, notify) {
    const key = posterKey(row);
    if (!subscribers.has(key)) subscribers.set(key, new Set());
    const set = subscribers.get(key);
    set.add(notify);
    return () => {
      set.delete(notify);
      if (!set.size) subscribers.delete(key);
    };
  }
  function enqueue(row, front = false) {
    const key = posterKey(row);
    if (
      !row.title ||
      !["film", "series"].includes(lookupFields(row).medium) ||
      current(row) ||
      running.has(key)
    )
      return;
    queue.set(key, { row, front });
    pump();
  }
  function pump() {
    while (workers < 3 && queue.size) {
      const [key, { row }] =
        [...queue.entries()].find(([, job]) => job.front) ||
        queue.entries().next().value;
      queue.delete(key);
      if (current(row)) continue;
      workers++;
      running.add(key);
      (async () => {
        try {
          if (pauseUntil > Date.now()) await delay(pauseUntil - Date.now());
          const data = await request({ op: "match", row: lookupFields(row) });
          publish(row, data);
        } catch (error) {
          if (error.retryAfter || error.status === 429)
            pauseUntil =
              Date.now() + Math.max(30, error.retryAfter || 0) * 1000;
          else pauseUntil = Date.now() + 4000;
          publish(row, { state: "error" });
        } finally {
          await delay(480);
          running.delete(key);
          workers--;
          pump();
        }
      })();
    }
  }
  async function warm(rows, local, signal) {
    const pending = rows.filter(
      (row) =>
        !current(row) &&
        row.title &&
        ["film", "series"].includes(lookupFields(row).medium),
    );
    for (let offset = 0; offset < pending.length; offset += 64) {
      if (signal.aborted) return;
      const batch = pending.slice(offset, offset + 64);
      if (local) {
        try {
          const data = await request(
            { op: "cached", rows: batch.map(lookupFields) },
            signal,
          );
          if (signal.aborted) return;
          data.results.forEach((value, i) => {
            if (value && batch[i] && !current(batch[i]))
              publish(batch[i], value);
          });
        } catch {
          if (signal.aborted) return;
        }
      }
      for (const row of batch) enqueue(row);
    }
  }
  return { current, publish, observe, enqueue, warm };
}
