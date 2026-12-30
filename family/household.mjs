import { accountId } from "../src/family/account.js";
import { syncPublicLists } from "./public-lists.mjs";

export function household({ request, interval } = {}) {
  const entries = new Map();
  return {
    start(input, { force = false } = {}) {
      const account = accountId(input);
      const entry = entries.get(account) ?? {};
      if (entry.task) return entry.task;
      if (!entries.has(account) && entries.size === 2) {
        const idle = [...entries.keys()].find((key) => !entries.get(key).task);
        if (!idle) throw Error("已有两人正在同步，请稍后再试。");
        entries.delete(idle);
      }
      entries.delete(account);
      entries.set(account, entry);
      if (
        !force &&
        entry.status?.state === "done" &&
        Date.now() - entry.last.at < 30 * 60_000
      )
        return Promise.resolve();
      const controller = new AbortController();
      entry.controller = controller;
      const saved = entry.last ?? { account };
      entry.status = { ...saved, state: "reading" };
      const progress = (progress) => {
        entry.status = { ...saved, state: "reading", progress };
      };
      entry.task = syncPublicLists(account, {
        request,
        interval,
        progress,
        signal: controller.signal,
      })
        .then((data) => {
          controller.signal.throwIfAborted();
          entry.last = { ...data, at: Date.now() };
          entry.status = { ...entry.last, state: "done" };
        })
        .catch((error) => {
          entry.status = controller.signal.aborted
            ? { ...saved, state: "stopped" }
            : {
                ...saved,
                state: "error",
                error: /[\u4e00-\u9fff]/.test(error.message)
                  ? error.message
                  : "网络连接失败，请稍后再试。",
              };
        })
        .finally(() => {
          entry.task = null;
          entry.controller = null;
        });
      return entry.task;
    },
    stop(input) {
      entries.get(accountId(input))?.controller?.abort();
    },
    status(input) {
      return entries.get(accountId(input))?.status ?? null;
    },
  };
}
