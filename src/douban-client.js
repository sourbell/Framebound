import { mark, review } from "./douban-mark.js";
import { addImprint } from "./imprint.js";
import { parseListPage } from "./list-page.js";
import { listReader } from "./read-lists.js";
import { brandNames } from "./language.js";

const origin = "https://movie.douban.com";

// Run at document-start so a redirect on Douban's 404 page can't take over.
export function routeDouban(name, mount, listenForLanguage) {
  const route = "/framebound";
  if (location.origin !== origin || window.top !== window) return;

  if (["/criterion", "/criterion/"].includes(location.pathname)) {
    // Update old bookmarks in place before Douban's redirect can run.
    history.replaceState(
      history.state,
      "",
      route + location.search + location.hash,
    );
  } else if (![route, route + "/"].includes(location.pathname)) {
    const addLink = () => {
      const list = document.querySelector(
        "#db-global-nav .global-nav-items ul",
      );
      const target =
        list ?? document.querySelector("#db-nav-movie .nav-secondary ul");
      if (!target || target.querySelector("[data-afterimage-nav]")) return;
      const market = Array.from(target.querySelectorAll("li > a"))
        .find((a) => a.textContent.trim() === "豆品")
        ?.closest("li");
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = origin + route;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("data-afterimage-nav", "");
      link.textContent = name;
      item.append(link);
      if (market) market.after(item);
      else target.append(item);
      return link;
    };
    const decorate = () => {
      const link = addLink();
      const imprint = addImprint();
      if (link || imprint)
        listenForLanguage?.((locale) => {
          if (link) {
            link.textContent = brandNames[locale];
            link.lang = locale;
          }
          imprint?.(locale);
        });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", decorate, { once: true });
    } else decorate();
    return;
  }

  // Both installations may run at document-start. Leave an existing archive
  // alone, including older extension versions that predate the ownership flag.
  if (
    document.documentElement?.hasAttribute("data-framebound-userscript") ||
    document.querySelector("iframe[data-framebound-extension]") ||
    document.querySelector(
      'iframe[src^="chrome-extension://"][src$="/index.html"]',
    )?.title === name
  )
    return;
  mount();
}

// In a userscript the caller and the same-origin handler are in the same
// sandbox. Pass the API directly to the app; never publish a message listener,
// a page-visible bridge, or the lower-level account/form helpers.
export function mountDouban(name, mount) {
  routeDouban(name, () => {
    const claim = () =>
      document.documentElement?.setAttribute("data-framebound-userscript", "");
    claim();
    const receive = createDoubanHandler();
    mount(
      createDoubanClient((operation, fields) =>
        receive({ operation, ...fields }),
      ),
    );
    // The synchronous document replacement may have created a new <html>.
    claim();
  });
}

// Both targets share list validation, cancellation and write serialization.
// Only the extension iframe needs a transport across execution contexts.
export function createDoubanClient(rpc) {
  const syncLists = listReader(rpc);

  let busy = false;
  async function exclusive(work) {
    if (busy) throw new Error("正在同步，请稍候。");
    busy = true;
    try {
      return await work();
    } finally {
      busy = false;
    }
  }

  function write(operation, fields) {
    return exclusive(() => {
      const submit = () => rpc(operation, fields);
      // Both operations update the same interest form, even across tabs.
      return globalThis.navigator?.locks
        ? navigator.locks.request(
            "frame:mark:" + fields.id,
            { ifAvailable: true },
            (lock) => {
              if (!lock)
                throw new Error("另一页正在标记这部影片，请稍后核对。");
              return submit();
            },
          )
        : submit();
    });
  }

  return Object.freeze({
    async currentUser(signal) {
      if (!signal) return rpc("identity");
      signal.throwIfAborted();
      const request = crypto.randomUUID();
      const cancel = () => rpc("cancel", { request }).catch(() => {});
      signal.addEventListener("abort", cancel, { once: true });
      try {
        const user = await rpc("identity", { request });
        signal.throwIfAborted();
        return user;
      } finally {
        signal.removeEventListener("abort", cancel);
      }
    },
    synopsis: (id) => rpc("synopsis", { id }),
    sync: (slug, onProgress, signal) =>
      exclusive(() => syncLists(slug, onProgress, signal, false)),
    syncAll: (slug, onProgress, signal) =>
      exclusive(() => syncLists(slug, onProgress, signal, true)),
    mark: (slug, id, interest) => write("mark", { slug, id, interest }),
    readReview: (slug, id) => exclusive(() => rpc("readReview", { slug, id })),
    writeReview: (slug, id, expected, comment, confirmPublic) =>
      write("writeReview", { slug, id, expected, comment, confirmPublic }),
  });
}

export function createDoubanHandler() {
  const sessionError = "豆瓣账号发生变化，请重新确认后再同步。";
  const parseError = "未能识别豆瓣「看过」页面，未替换本地记录。";
  const blockedError =
    "豆瓣暂时限制了访问，已停止同步。请稍后再试，或先在豆瓣完成验证。";
  const slugFromPath = (path) =>
    /^\/people\/([a-zA-Z0-9_.-]+)\/?$/.exec(path)?.[1];

  function account(doc) {
    const links = doc.querySelectorAll(
      '#db-global-nav .top-nav-info a[href*="/people/"], #db-nav-movie .nav-secondary a[href*="/people/"]',
    );
    const ids = new Set();
    for (const link of links) {
      const user = new URL(link.getAttribute("href"), origin);
      const slug = slugFromPath(user.pathname);
      if (["https://www.douban.com", origin].includes(user.origin) && slug)
        ids.add(slug);
    }
    if (ids.size > 1) throw new Error(sessionError);
    return ids.values().next().value ?? null;
  }

  // Douban may render /mine in place instead of redirecting to /people/<id>/.
  // Only the signed-in user's own profile navigation is authoritative. Links in
  // the feed and other people's public collections must not establish identity.
  function mineOwner({ url, doc }) {
    const redirected = slugFromPath(url.pathname);
    if (!redirected && !/^\/mine\/?$/.test(url.pathname)) return null;
    if (doc.querySelector('#db-global-nav a[href*="/login"]')) return null;
    const ids = new Set([redirected, account(doc)].filter(Boolean));
    for (const link of doc.querySelectorAll(
      '#db-usr-profile a[href*="/collect"]',
    )) {
      const target = new URL(link.getAttribute("href"), url);
      const slug = /^\/people\/([a-zA-Z0-9_.-]+)\/collect\/?$/.exec(
        target.pathname,
      )?.[1];
      if (target.origin === origin && slug) ids.add(slug);
    }
    if (ids.size > 1) throw new Error(sessionError);
    return ids.values().next().value ?? null;
  }

  async function read(path, signal, subject = false) {
    const timeout = AbortSignal.timeout(20000);
    const blocked = () =>
      Object.assign(
        new Error(subject ? "豆瓣暂时限制了访问，请稍后再试。" : blockedError),
        { code: "blocked" },
      );
    try {
      const response = await fetch(path, {
        credentials: "same-origin",
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        ...(subject && { redirect: "manual", referrerPolicy: "no-referrer" }),
      });
      if (
        [401, 403, 429].includes(response.status) ||
        response.type === "opaqueredirect"
      )
        throw blocked();
      const url = new URL(response.url);
      if (
        url.origin !== origin ||
        /^\/(?:sorry|captcha|verify|login)\b/.test(url.pathname)
      )
        throw blocked();
      if (subject) {
        if (url.pathname !== path || response.redirected)
          throw new Error("豆瓣条目与当前影片不符。");
        if ([404, 410].includes(response.status)) return null;
      }
      if (!response.ok)
        throw new Error(
          "豆瓣暂时无法读取（" + response.status + "），请稍后再试。",
        );
      // A template fragment keeps images and all other external resources inert.
      const doc = document.createElement("template");
      doc.innerHTML = await response.text();
      if (
        doc.content.querySelector(
          'input[name="captcha-solution"], #captcha_image, #captcha-solution, #captcha, form[action*="/verify"]',
        )
      ) {
        throw blocked();
      }
      return { url, doc: doc.content };
    } catch (error) {
      if (timeout.aborted)
        throw new Error(
          subject
            ? "读取豆瓣简介超时。"
            : "读取豆瓣超时，已暂停同步，请稍后再试。",
        );
      if (error instanceof TypeError)
        throw new Error("未能连接豆瓣，请检查网络和登录状态。");
      throw error;
    }
  }

  async function synopsis(id) {
    if (typeof id !== "string" || !/^[1-9]\d{0,13}$/.test(id))
      throw new Error("无效的豆瓣条目编号。");
    const path = "/subject/" + id + "/";
    const page = await read(path, undefined, true);
    if (!page) return "";
    const { doc, url } = page;
    const canonical =
      doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ||
      doc.querySelector('meta[property="og:url"]')?.getAttribute("content");
    if (canonical) {
      const subject = new URL(canonical, url);
      if (
        subject.origin !== origin ||
        subject.pathname.replace(/\/?$/, "/") !== path
      )
        throw new Error("豆瓣条目与当前影片不符。");
    }
    const report =
      doc.querySelector("#link-report-intra") ||
      doc.querySelector("#link-report");
    // The expanded copy can be a sibling of a truncated preview.
    const node =
      report?.querySelector(".all.hidden") ||
      report?.querySelector('[property="v:summary"]') ||
      doc.querySelector('#content .related-info [property="v:summary"]');
    if (!node) {
      if (
        report ||
        canonical ||
        doc.querySelector('#content [property="v:itemreviewed"]')
      )
        return "";
      throw new Error("暂时无法识别豆瓣影片页面。");
    }
    for (const extra of node.querySelectorAll(
      "script, style, noscript, .copyright, .expand, .collapse, .more, .short, button",
    ))
      extra.remove();
    for (const br of node.querySelectorAll("br")) br.replaceWith("\n");
    for (const p of node.querySelectorAll("p")) p.after("\n");
    return node.textContent
      .replace(/©\s*豆瓣.*$/s, "")
      .replace(/\s*[（(]?(?:展开|收起|折叠)(?:全部|全文)?[）)]?\s*$/, "")
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\s+/g, " "))
      .filter(Boolean)
      .join("\n");
  }

  async function identity(signal) {
    const home = await read("/", signal);
    const user = account(home.doc);
    if (user) return user;
    if (
      home.doc.querySelector(
        '#db-global-nav a[href*="/login"], #db-global-nav a[href*="passport/login"]',
      )
    ) {
      return null;
    }
    return mineOwner(await read("/mine", signal));
  }

  async function collect(slug, start, signal, list, category) {
    const path = "/people/" + slug + "/" + list;
    const invalid =
      list === "wish"
        ? "未能识别豆瓣「想看」页面，未替换本地记录。"
        : parseError;
    const { url, doc } = await read(
      path +
        "?start=" +
        start +
        "&sort=time&mode=grid" +
        (category ? "&filter=all&type=" + category : ""),
      signal,
    );
    if (url.pathname.replace(/\/$/, "") !== path) throw new Error(invalid);
    const active = account(doc);
    if (active && active !== slug) throw new Error(sessionError);
    if (doc.querySelector('#db-global-nav a[href*="/login"]'))
      throw new Error(sessionError);
    return parseListPage({ doc, url, path, list, start, category, invalid });
  }

  let activeRequest;
  let cursor;
  return async function receive(message) {
    const { operation, request, slug, start, category } = message;
    // Looking up a film must never take the sync lock or change its cursor.
    if (operation === "synopsis") return synopsis(message.id);
    if (operation === "cancel") {
      if (request && activeRequest?.request === request)
        activeRequest.controller.abort();
      if (request && cursor?.request === request) cursor = undefined;
      return null;
    }
    if (activeRequest) throw new Error("正在读取豆瓣，请稍候。");
    const controller = new AbortController();
    activeRequest = { request, controller };
    try {
      if (operation === "identity") return await identity(controller.signal);
      if (operation === "mark") {
        return await mark(
          { slug, id: message.id, interest: message.interest },
          { read, identity, account, signal: controller.signal },
        );
      }
      if (operation === "readReview" || operation === "writeReview") {
        return await review(message, {
          read,
          identity,
          account,
          signal: controller.signal,
        });
      }
      if (
        !["page", "wishPage"].includes(operation) ||
        !request ||
        !slug ||
        !Number.isSafeInteger(start) ||
        start < 0
      ) {
        throw new Error(parseError);
      }
      if (start === 0 && category === undefined) {
        cursor = undefined;
        if (slug !== (await identity(controller.signal)))
          throw new Error(sessionError);
      } else if (
        cursor?.request !== request ||
        cursor.operation !== operation ||
        cursor.slug !== slug ||
        cursor.category !== category ||
        cursor.start !== start
      ) {
        throw new Error(sessionError);
      }
      const result = await collect(
        slug,
        start,
        controller.signal,
        operation === "wishPage" ? "wish" : "collect",
        category,
      );
      if (result.split || (category === "movie" && result.next == null)) {
        cursor = {
          request,
          operation,
          slug,
          start: 0,
          category: result.split ? "movie" : "tv",
        };
        return result;
      }
      cursor =
        result.next == null
          ? undefined
          : { request, operation, slug, category, start: result.next };
      return result;
    } finally {
      activeRequest = undefined;
    }
  };
}
