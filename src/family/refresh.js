import { webSync } from "./public-sync.js";

export async function callHome(op, { account, force, signal }) {
  const response = await fetch("/api/" + op, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account, force }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  const body = await response.json();
  if (!response.ok)
    throw Error(body.error || "暂时无法连接家庭版，请重新打开服务。");
  return body;
}

const cooldown = "lastAttempt";
export function rememberAttempt(library, status) {
  try {
    library.settings.setItem(
      cooldown,
      JSON.stringify({ ...status, at: Date.now() }),
    );
  } catch {
    // A full storage quota should not hide the error from the reader.
  }
}
export async function refreshShelf(
  library,
  {
    force = false,
    signal = new AbortController().signal,
    api = callHome,
    report,
    interval = 2000,
    getIndex = async () => undefined,
    hosted = false,
    sync = webSync,
  },
) {
  const { account, settings } = library;
  const request = { account, signal, force };
  const remember = (status) => {
    rememberAttempt(library, status);
    report(status);
  };
  try {
    signal.throwIfAborted();
    const last = JSON.parse(settings.getItem(cooldown) ?? "null");
    const resume =
      !force && last?.state === "reading" && Date.now() - last.at < 1800000;
    if (!force && !resume) {
      if (last && last.state !== "done" && Date.now() - last.at < 1800000)
        return report(last);
      if (Date.now() - library.read().syncedAt < 1800000)
        return report({ state: "done" });
    }
    let op = resume ? "status" : "start";
    while (!signal.aborted) {
      if (hosted) {
        rememberAttempt(library, { state: "reading" });
        report({ state: "reading" });
      }
      const result = hosted
        ? await sync({ ...request, report, library })
        : await api(op, request);
      signal.throwIfAborted();
      if (account !== result.account)
        throw Error("返回的片库与当前豆瓣 ID 不一致。");
      if (result.state === "done") {
        const index = await getIndex();
        signal.throwIfAborted();
        try {
          library.accept(result, index);
        } catch (error) {
          if (error.removed)
            return report({
              state: "review",
              snapshot: result,
              index,
              removed: error.removed,
            });
          throw error;
        }
        return remember({ state: "done" });
      }
      if (result.state !== "reading")
        return remember({ state: result.state, error: result.error });
      if (op === "start") rememberAttempt(library, { state: "reading" });
      report({ state: "reading", progress: result.progress });
      op = "status";
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  } catch (error) {
    if (!signal.aborted) {
      const message =
        error.name === "QuotaExceededError"
          ? "浏览器空间不足，无法保存片库。"
          : /[\u4e00-\u9fff]/.test(error.message)
            ? error.message
            : "无法连接家庭版，请检查网络后重试。";
      remember({ state: "error", error: message });
    }
  }
}
