// Runs in the isolated top-frame content script. Neither the form's session
// context nor the viewer's comments/ratings cross the extension bridge.
(() => {
  const origin = "https://movie.douban.com";
  const invalid = () => new Error("豆瓣标记表单已变化，请到豆瓣条目核对。");
  const conflict = () =>
    new Error("豆瓣已有其他标记或附加内容，已保留原记录。请到豆瓣条目处理。");
  const restricted = () =>
    Object.assign(new Error("请先在豆瓣登录或完成验证，再重试。"), {
      code: "blocked",
    });
  const unknown = () => new Error("未确认豆瓣的最终状态，请先到豆瓣核对。");

  async function request(path, signal, body) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "manual",
      referrerPolicy: "no-referrer",
      signal,
      headers: path.startsWith("/j/")
        ? { "X-Requested-With": "XMLHttpRequest", Accept: "application/json" }
        : {},
      ...(body && { body }),
    });
    if ([401, 403, 429].includes(response.status)) throw restricted();
    // The site's regular remove form redirects back to the subject. A
    // redirect is not a receipt: always read back the actual interest.
    if (
      body &&
      path.endsWith("/remove") &&
      (response.type === "opaqueredirect" || response.status === 302)
    )
      return;
    if (!response.ok || response.url !== origin + path || response.redirected)
      throw unknown();
    if (!path.startsWith("/j/")) return;
    try {
      return JSON.parse(await response.text());
    } catch {
      throw unknown();
    }
  }

  // Read the neutral edit form. Supplying ?interest=... here would
  // preselect the requested value and can mask an existing "watched".
  async function inspect(path, signal) {
    const result = await request(path, signal);
    const status = result?.interest_status;
    if (!["", "wish", "collect"].includes(status)) {
      if (status === "do") throw conflict();
      throw invalid();
    }
    if (typeof result.html !== "string" || !Array.isArray(result.tags))
      throw invalid();
    const template = document.createElement("template");
    template.innerHTML = result.html;
    const form = template.content.querySelector("form");
    const privacy = form?.querySelector(
      'input[type="checkbox"][name="private"]',
    );
    if (
      form?.getAttribute("method")?.toLowerCase() !== "post" ||
      new URL(form.getAttribute("action"), origin).href !== origin + path ||
      !privacy ||
      privacy.hasAttribute("disabled") ||
      (privacy.getAttribute("value") ?? "on") !== "on"
    )
      throw invalid();
    const radios = [
      ...form.querySelectorAll('input[type="radio"][name="interest"]'),
    ];
    const checked = radios.filter((item) => item.hasAttribute("checked"));
    if (
      !["wish", "collect"].every((s) =>
        radios.some((r) => r.getAttribute("value") === s),
      ) ||
      checked.length !== Number(!!status) ||
      (status && checked[0].getAttribute("value") !== status)
    )
      throw invalid();
    return {
      status,
      privateMark: privacy.hasAttribute("checked"),
      extras:
        result.tags.length > 0 ||
        !!form.querySelector('[name="tags"]')?.getAttribute("value")?.trim() ||
        !!form.querySelector('[name="comment"]')?.textContent.trim() ||
        !!form.querySelector('[name="rating"]')?.getAttribute("value")?.trim(),
    };
  }

  function formKey(doc, id, status, interest) {
    const path = "/subject/" + id + "/";
    const canonical =
      doc.querySelector('meta[property="og:url"]')?.getAttribute("content") ||
      doc.querySelector('link[rel="canonical"]')?.getAttribute("href");
    const area = doc.querySelector("#interest_sect_level");
    if (
      !area ||
      !canonical ||
      new URL(canonical, origin).href !== origin + path
    )
      throw invalid();
    if (status) {
      const form = area.querySelector("form.miniform");
      if (
        !area.querySelector('a.collect_btn[name="pbtn-' + id + '"]') ||
        form?.getAttribute("method")?.toLowerCase() !== "post" ||
        new URL(form.getAttribute("action"), origin + path).href !==
          origin + path + "remove"
      )
        throw invalid();
      return form.querySelector('input[name="ck"]')?.getAttribute("value");
    }
    const a = area.querySelector(
      'a.collect_btn[name="pbtn-' + id + "-" + interest + '"]',
    );
    if (!a) throw invalid();
    const link = new URL(a.getAttribute("href"), origin + path);
    if (
      link.origin !== origin ||
      link.pathname !== path ||
      link.searchParams.get("interest") !== interest
    )
      throw invalid();
    return link.searchParams.get("ck");
  }

  globalThis.frameDoubanMark = async function mark(
    { slug, id, interest },
    { read, identity, account, signal },
  ) {
    if (
      typeof slug !== "string" ||
      !/^[a-zA-Z0-9_.-]+$/.test(slug) ||
      typeof id !== "string" ||
      !/^[1-9]\d{0,13}$/.test(id) ||
      !["wish", "collect", "unwish"].includes(interest)
    )
      throw new Error("豆瓣账号、条目编号或标记无效。");
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
    const path = "/j/subject/" + id + "/interest";
    const subject = "/subject/" + id + "/";
    const target = interest === "unwish" ? "" : interest;
    const wrongUser = () => new Error("豆瓣账号不符，请切回绑定账号再试。");
    try {
      const page = await read(subject, timeout, true);
      if (!page || page.doc.querySelector('#db-global-nav a[href*="/login"]'))
        throw restricted();
      const user = account(page.doc);
      if (user && user !== slug) throw wrongUser();
      if ((await identity(timeout)) !== slug) throw wrongUser();
      const { status, extras } = await inspect(path, timeout);
      if (status === target) return { interest, changed: false };
      if (status === "collect" || extras || (!target && status !== "wish"))
        throw conflict();
      const ck = formKey(page.doc, id, status, interest);
      if (!ck || ck.length > 128) throw invalid();
      if (target) {
        const result = await request(
          path,
          timeout,
          new URLSearchParams({
            ck,
            interest: target,
            private: "on",
          }),
        );
        if (result?.r !== 0 && result?.r !== "0") throw unknown();
      } else {
        await request(subject + "remove", timeout, new URLSearchParams({ ck }));
      }
      const after = await inspect(path, timeout);
      if (after.status !== target) throw unknown();
      return {
        interest,
        changed: true,
        ...(target && !after.privateMark && { privacyUnconfirmed: true }),
      };
    } catch (error) {
      if (timeout.aborted || error instanceof TypeError) throw unknown();
      throw error;
    }
  };
})();
