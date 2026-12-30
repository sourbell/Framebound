import { accountId } from "./account.js";
import { withOwner } from "./cloud.js";
import { listReader } from "../read-lists.js";
import { pageDraft, clearDraft } from "./checkpoint.js";

export async function collectPublicLists(
  input,
  { readPage, signal, progress, interval = 2200 } = {},
) {
  const account = accountId(input);
  const unavailable = { collect: 0, wish: 0 };
  const syncLists = listReader(async (operation, { start, category, page }) => {
    if (operation === "cancel") return;
    const list = operation === "page" ? "collect" : "wish";
    try {
      const result = await readPage({ account, list, start, category, signal });
      if (!result.split) unavailable[list] += result.omitted;
      return result;
    } catch (error) {
      const where =
        (list === "collect" ? "看过" : "想看") +
        (category === "movie" ? " · 电影" : category === "tv" ? " · 剧集" : "");
      const why = /[\u4e00-\u9fff]/.test(error.message)
        ? error.message
        : "网络连接失败，请稍后重试。";
      throw Error(where + " · 第 " + page + " 页：" + why);
    }
  }, interval);
  const result = await syncLists(account, progress, signal, true);
  return { account, ...result, unavailable };
}

export async function webPage({ signal, ...fields }, request = fetch) {
  const res = await request("/api/page", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(withOwner(fields)),
    signal: AbortSignal.any([signal, AbortSignal.timeout(26000)]),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("登录可能已过期，请刷新页面重新登录。");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "暂时无法读取公开片单。");
  if (
    data.account !== fields.account ||
    data.list !== fields.list ||
    data.start !== fields.start ||
    data.category !== fields.category
  )
    throw Error("同步分页不一致。");
  return data.page;
}
export async function webSync({
  account,
  signal,
  report,
  readPage = webPage,
  interval,
  library,
}) {
  const draft = library ? pageDraft(library, readPage, interval) : null;
  const data = await collectPublicLists(account, {
    signal,
    interval: draft ? 0 : interval,
    readPage: draft?.readPage || readPage,
    progress: (progress) => report({ state: "reading", progress }),
  });
  if (library) clearDraft(library);
  return { ...data, state: "done", at: Date.now() };
}
