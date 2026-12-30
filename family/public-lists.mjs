import { parseHTML } from "linkedom";
import { accountId } from "../src/family/account.js";
import { parseListPage } from "../src/list-page.js";
import { collectPublicLists } from "../src/family/public-sync.js";

const origin = "https://movie.douban.com";
export async function readPublicPage(
  { account, list, start = 0, category, signal },
  request = fetch,
) {
  const id = accountId(account);
  if (
    !["collect", "wish"].includes(list) ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start > 50000 ||
    !["movie", "tv", undefined].includes(category)
  )
    throw Error("无效的分页请求。");
  const path = "/people/" + id + "/" + list;
  const url = new URL(path, origin);
  url.search = new URLSearchParams({
    start,
    sort: "time",
    mode: "grid",
    filter: "all",
    type: category || "all",
  });
  const response = await request(url, {
    credentials: "omit",
    redirect: "manual",
    signal: AbortSignal.any([
      AbortSignal.timeout(18000),
      ...(signal ? [signal] : []),
    ]),
  });
  if (response.status === 404)
    throw Error("没有找到这个豆瓣 ID，请核对个人主页。");
  if (
    response.redirected ||
    (response.status >= 300 && response.status < 400) ||
    [401, 403, 429].includes(response.status)
  )
    throw Error("豆瓣要求登录、验证或限制了访问，已停止读取。");
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    throw Error("暂时无法读取豆瓣公开片单。");
  const { document: doc } = parseHTML(await response.text());
  const invalid = "无法核对公开片单，请稍后再试。";
  const heading = doc.querySelector("h1")?.textContent ?? "";
  const name = list === "collect" ? "看过" : "想看";
  const article = doc.querySelector("#content .article")?.textContent ?? "";
  const empty =
    !start &&
    /[（(]\s*0\s*[)）]\s*$/.test(heading) &&
    /(?:还没|暂无|尚无|没有)/.test(article) &&
    article.includes(name) &&
    !/(登录|验证|权限|私密|未公开)/.test(article);
  if ((!doc.querySelector(".grid-view") && !empty) || !heading.includes(name)) {
    if (
      /请登录|登录后|安全验证|访问异常|访问受限|验证码/.test(
        doc.body.textContent,
      )
    )
      throw Error("豆瓣要求登录或验证，已停止读取。");
    throw Error("未找到公开片单，可能未公开或 ID 有误。");
  }
  const owners = Array.from(
    doc.querySelectorAll("#db-usr-profile a[href]"),
    (link) => new URL(link.getAttribute("href"), url),
  )
    .filter((u) => u.origin === origin || u.origin === "https://www.douban.com")
    .map((u) => /^\/people\/([^/]+)\/?$/.exec(u.pathname)?.[1])
    .filter(Boolean);
  if (!owners.length || owners.some((owner) => owner !== id))
    throw Error("公开页面的豆瓣 ID 与当前账号不一致。");
  const parsed = parseListPage({
    doc,
    url,
    path,
    list,
    start,
    category,
    publicView: true,
    invalid: "片单的条目或下一页地址无法核对。",
  });
  if (
    !Number.isSafeInteger(parsed.expected) ||
    parsed.expected > 50000 ||
    parsed.next > parsed.expected
  )
    throw Error(invalid);
  return parsed;
}

export function syncPublicLists(input, { request = fetch, ...options } = {}) {
  return collectPublicLists(input, {
    ...options,
    readPage: (page) => readPublicPage(page, request),
  });
}
