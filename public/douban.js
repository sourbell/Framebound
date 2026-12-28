(() => {
  const origin = "https://movie.douban.com";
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
      link.textContent = chrome.runtime.getManifest().name;
      item.append(link);
      if (market) market.after(item);
      else target.append(item);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", addLink, { once: true });
    } else addLink();
    return;
  }

  // Replace Douban's redirecting 404 before its scripts run. Aborting the
  // navigation at document_start can leave the tab waiting for its first paint.
  // Complete a new, static document stream; keep all personal UI in the frame.
  document.open();
  document.write(
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head>' +
      '<body style="margin:0;background:#100f0e;overflow:hidden"></body></html>',
  );
  document.close();
  document.title = chrome.runtime.getManifest().name;
  const frame = document.createElement("iframe");
  frame.title = document.title;
  frame.allow = "clipboard-write 'src'";
  frame.style.cssText = "display:block;border:0;width:100%;height:100vh";
  frame.src = chrome.runtime.getURL("index.html");
  document.body.append(frame);
  // The host document is otherwise empty. Route the first arrow key into
  // the atlas without waiting for a mouse click, only on /framebound.
  frame.focus({ preventScroll: true });

  const sessionError = "豆瓣账号发生变化，请重新确认后再同步。";
  const parseError = "未能识别豆瓣「看过」页面，未替换本地记录。";
  const blockedError =
    "豆瓣暂时限制了访问，已停止同步。请稍后再试，或先在豆瓣完成验证。";
  const slugFromPath = (path) =>
    /^\/people\/([a-zA-Z0-9_.-]+)\/?$/.exec(path)?.[1];
  const clean = (node) => node?.textContent?.replace(/\s+/g, " ").trim() || "";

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

  function parseFilm(item, invalid) {
    const link = item.querySelector(".title a");
    const subject = new URL(link?.getAttribute("href") || "", origin);
    const id = /^\/subject\/([1-9]\d{0,13})\/?$/.exec(subject.pathname)?.[1];
    const date = clean(item.querySelector(".date")).match(
      /\b\d{4}-\d{2}-\d{2}\b/,
    )?.[0];
    const year = clean(item.querySelector(".intro")).match(
      /\b(?:18|19|20)\d{2}\b/,
    )?.[0];
    const names = clean(link)
      .split(/\s+\/\s+/)
      .map((name) => name.trim())
      .filter(Boolean);
    const title = names.shift();
    if (subject.origin !== origin || !id || !title) throw new Error(invalid);
    // Some restricted titles retain an ID but have no date. Keep the row so
    // pagination, the final count and subsequent manual matching stay intact.
    const film = { id, title, date: date ?? "", aliases: names };
    if (year) film.year = Number(year);
    return film;
  }

  async function collect(slug, start, signal, list) {
    const path = "/people/" + slug + "/" + list;
    const invalid =
      list === "wish"
        ? "未能识别豆瓣「想看」页面，未替换本地记录。"
        : parseError;
    const { url, doc } = await read(
      path + "?start=" + start + "&sort=time&mode=grid",
      signal,
    );
    if (url.pathname.replace(/\/$/, "") !== path) throw new Error(invalid);
    const active = account(doc);
    if (active && active !== slug) throw new Error(sessionError);
    if (doc.querySelector('#db-global-nav a[href*="/login"]'))
      throw new Error(sessionError);
    const grid =
      doc.querySelector(".grid-view") || doc.querySelector("#content .article");
    const films = Array.from(grid?.querySelectorAll(".item") || [], (item) =>
      parseFilm(item, invalid),
    );
    const count = clean(doc.querySelector("h1")).match(
      /[（(]\s*([\d,]+)\s*[)）]\s*$/,
    );
    const expected = count ? Number(count[1].replaceAll(",", "")) : undefined;
    if (!films.length && (start || expected !== 0)) {
      throw new Error(invalid);
    }
    const total =
      Number(
        doc
          .querySelector(".paginator .thispage")
          ?.getAttribute("data-total-page"),
      ) || undefined;
    const link = doc.querySelector(".paginator .next a");
    let next = null;
    if (link) {
      const nextURL = new URL(link.getAttribute("href"), url);
      next = Number(nextURL.searchParams.get("start"));
      if (
        nextURL.origin !== origin ||
        nextURL.pathname.replace(/\/$/, "") !== path ||
        !Number.isSafeInteger(next) ||
        next !== start + films.length
      )
        throw new Error(invalid);
    }
    // Do not replace a large local library with the first page if the site's
    // pagination markup changes or its response is interrupted.
    if (next == null && expected != null && start + films.length !== expected) {
      throw new Error("豆瓣记录不完整，未替换本地记录。");
    }
    return { films, next, total };
  }

  let activeRequest;
  let cursor;
  async function receive(message) {
    const { operation, request, slug, start } = message;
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
        if (typeof globalThis.frameDoubanMark !== "function")
          throw new Error("请重新加载帧藏扩展，并刷新当前页面。");
        return await globalThis.frameDoubanMark(
          { slug, id: message.id, interest: message.interest },
          { read, identity, account, signal: controller.signal },
        );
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
      if (start === 0) {
        cursor = undefined;
        if (slug !== (await identity(controller.signal)))
          throw new Error(sessionError);
      } else if (
        cursor?.request !== request ||
        cursor.operation !== operation ||
        cursor.slug !== slug ||
        cursor.start !== start
      ) {
        throw new Error(sessionError);
      }
      const result = await collect(
        slug,
        start,
        controller.signal,
        operation === "wishPage" ? "wish" : "collect",
      );
      cursor =
        result.next == null
          ? undefined
          : { request, operation, slug, start: result.next };
      return result;
    } finally {
      activeRequest = undefined;
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (
      sender.id !== chrome.runtime.id ||
      message?.channel !== "criterion:sync"
    )
      return;
    receive(message).then(
      (value) => reply({ value }),
      (error) => reply({ error: error.message, code: error.code }),
    );
    return true;
  });
})();
