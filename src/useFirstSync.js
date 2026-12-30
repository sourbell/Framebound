import { useEffect, useRef, useState } from "react";
import { bridge, installed, settings } from "./runtime.js";

const firstRead = "afterimage.v1.firstRead";
const personal = "afterimage.v1.personal";

function fresh() {
  try {
    return settings.getItem(personal) == null && !settings.getItem(firstRead);
  } catch {
    // Without durable storage we cannot distinguish an upgrade from a first run.
    return false;
  }
}

export function readLists(client, account, signal, progress) {
  return client.syncAll(
    account,
    ({ list, page, total, count, category, expected }) => {
      if (signal.aborted) return;
      const label = list === "wish" ? "想看" : "看过";
      const position = total ? page + " / " + total : page;
      const type =
        category === "movie" ? "电影 · " : category === "tv" ? "剧集 · " : "";
      progress(
        `「${label}」${type}第 ${position} 页，已读 ${count}${expected ? " / " + expected : ""} 条`,
      );
    },
    signal,
  );
}

// Keep the first read at the collection level. The user can switch lists or
// close the data panel without losing progress or starting a second import.
export function useFirstSync(data) {
  const [task, setTask] = useState(null);
  const controller = useRef(null);
  const dismiss = () => {
    controller.current?.abort();
    if (task?.phase === "checking") {
      try {
        settings.setItem(firstRead, "attempted");
      } catch {
        // The current task is stopped even if persistence is unavailable.
      }
    }
    setTask(null);
  };

  useEffect(() => {
    if (!installed || !bridge?.currentUser || !bridge.syncAll || !fresh())
      return;
    const source = new AbortController();
    controller.current = source;
    const { signal } = source;
    async function start() {
      if (signal.aborted || !fresh()) return;
      setTask({ phase: "checking" });
      let account;
      try {
        account = await bridge.currentUser(signal);
      } catch (error) {
        if (!signal.aborted) {
          if (fresh()) settings.setItem(firstRead, "attempted");
          throw error;
        }
        return;
      }
      if (signal.aborted) return;
      if (!fresh()) return setTask(null);
      if (!account) return setTask({ phase: "guest" });

      // Claim before the first list request, not after confirmation. A stop,
      // rate limit or refresh must not silently start another full scan.
      settings.setItem(firstRead, "attempted");
      const progress = (status) =>
        setTask({ phase: "reading", account, status });
      progress("正在读取豆瓣「看过」…");
      const result = await readLists(bridge, account, signal, progress);
      if (!signal.aborted) setTask({ phase: "ready", account, ...result });
    }

    // Defer past React StrictMode's setup/cleanup probe. Serialize the
    // first-run check across simultaneously opened tabs when possible.
    Promise.resolve()
      .then(() => {
        if (signal.aborted) return;
        const locks = globalThis.navigator?.locks;
        return locks
          ? locks.request(
              "framebound:first-read",
              { ifAvailable: true },
              (lock) => lock && start(),
            )
          : start();
      })
      .catch((error) => {
        if (!signal.aborted) setTask({ phase: "error", error: error.message });
      });
    return () => source.abort();
  }, []);

  // Another tab may have imported an account while this one was still open.
  useEffect(() => {
    if (data.account || data.syncedAt) {
      controller.current?.abort();
      setTask(null);
    }
  }, [data.account, data.syncedAt]);

  return task && { ...task, dismiss };
}
