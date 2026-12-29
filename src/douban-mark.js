import { validReviewUpdate } from "./reviewText.js";

// The edit form, session context, ratings and tags stay in this handler.
// Only an explicit review preview exposes the current text to the archive.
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
  const privacy = form?.querySelector('input[type="checkbox"][name="private"]');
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
    form,
    tags: result.tags,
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
  if (!area || !canonical || new URL(canonical, origin).href !== origin + path)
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

async function withInterest(
  { slug, id },
  { read, identity, account, signal },
  handle,
) {
  if (
    typeof slug !== "string" ||
    !/^[a-zA-Z0-9_.-]+$/.test(slug) ||
    typeof id !== "string" ||
    !/^[1-9]\d{0,13}$/.test(id)
  )
    throw new Error("豆瓣账号、条目编号或标记无效。");
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
  const path = "/j/subject/" + id + "/interest";
  const subject = "/subject/" + id + "/";
  const wrongUser = () => new Error("豆瓣账号不符，请切回绑定账号再试。");
  try {
    const page = await read(subject, timeout, true);
    if (!page || page.doc.querySelector('#db-global-nav a[href*="/login"]'))
      throw restricted();
    const user = account(page.doc);
    if (user && user !== slug) throw wrongUser();
    if ((await identity(timeout)) !== slug) throw wrongUser();
    const current = await inspect(path, timeout);
    return await handle({ doc: page.doc, current, path, subject, timeout });
  } catch (error) {
    if (timeout.aborted || error instanceof TypeError) throw unknown();
    throw error;
  }
}

export async function mark({ slug, id, interest }, context) {
  if (!["wish", "collect", "unwish"].includes(interest))
    throw new Error("豆瓣账号、条目编号或标记无效。");
  const target = interest === "unwish" ? "" : interest;
  return withInterest(
    { slug, id },
    context,
    async ({ doc, current, path, subject, timeout }) => {
      const { status, extras } = current;
      if (status === target) return { interest, changed: false };
      if (status === "collect" || extras || (!target && status !== "wish"))
        throw conflict();
      const ck = formKey(doc, id, status, interest);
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
    },
  );
}

function reviewFields({ status, privateMark, form, tags }) {
  if (status !== "collect")
    throw new Error("请先在豆瓣标记「看过」，再写入观影札记。");
  function field(name, selector) {
    const nodes = form.querySelectorAll('[name="' + name + '"]');
    if (
      nodes.length !== 1 ||
      !nodes[0].matches(selector) ||
      nodes[0].hasAttribute("disabled")
    )
      throw invalid();
    return nodes[0];
  }
  field("private", 'input[type="checkbox"]');
  const textarea = field("comment", "textarea");
  const max = textarea.getAttribute("maxlength");
  const rating = field("rating", 'input[type="hidden"]').getAttribute("value");
  const foldcollect = field("foldcollect", 'input[type="hidden"]').getAttribute(
    "value",
  );
  const tagText = field("tags", 'input[type="text"]')
    .getAttribute("value")
    ?.trim();
  if (
    !/^[1-9]\d*$/.test(max) ||
    !/^[1-5]?$/.test(rating) ||
    !["F", "T"].includes(foldcollect)
  )
    throw invalid();
  // The neutral form can leave the text input empty and hydrate it from
  // result.tags. Never use my_tags or popular_tags (suggestions), or guess
  // which selected tags are authoritative when both sources disagree.
  if (
    !tags.every((tag) => typeof tag === "string" && /^[^\s,，]+$/u.test(tag)) ||
    (tagText &&
      tags.length &&
      tagText.split(/\s+/).join(" ") !== tags.join(" "))
  )
    throw new Error("无法确认豆瓣原标签，已保留原记录。");
  return {
    preview: {
      comment: textarea.value.replace(/\r\n?/g, "\n"),
      privateMark,
      limit: Math.min(350, Number(max)),
    },
    rating,
    foldcollect,
    tags: tagText || tags.join(" "),
  };
}

export async function review(
  { operation, slug, id, expected, comment, confirmPublic },
  context,
) {
  const writing = operation === "writeReview";
  if (writing) {
    if (
      typeof expected?.comment !== "string" ||
      typeof expected.privateMark !== "boolean" ||
      !Number.isInteger(expected.limit) ||
      expected.limit < 1 ||
      expected.limit > 350 ||
      typeof comment !== "string" ||
      comment.length > expected.limit
    )
      throw new Error("短评或字数上限无效，请重新预览。");
    if (comment === expected.comment)
      return { changed: false, privateMark: expected.privateMark };
    if (!validReviewUpdate(expected.comment, comment))
      throw new Error(
        "只能追加或更新帧藏观影札记，请保留原短评和已有观影日期。",
      );
    if (!expected.privateMark && confirmPublic !== true)
      throw new Error("豆瓣短评是公开的，请再次确认后写入。");
  }
  return withInterest(
    { slug, id },
    context,
    async ({ doc, current, path, timeout }) => {
      const { preview, rating, foldcollect, tags } = reviewFields(current);
      const ck = formKey(doc, id, "collect", "collect");
      if (!ck || ck.length > 128) throw invalid();
      if (!writing) return preview;
      if (
        preview.privateMark !== expected.privateMark ||
        preview.limit !== expected.limit ||
        preview.comment !== expected.comment
      )
        throw new Error("豆瓣短评或可见性已变化，请重新预览后再写入。");
      // Allowlist only. Never serialize the whole form: share-shuo and
      // share-sina may have been preselected by the site's preferences.
      const body = new URLSearchParams({
        ck,
        interest: "collect",
        rating,
        foldcollect,
        tags,
        comment,
      });
      if (preview.privateMark) body.set("private", "on");
      try {
        const receipt = await request(path, timeout, body);
        if (receipt?.r !== 0 && receipt?.r !== "0") throw unknown();
        const after = reviewFields(await inspect(path, timeout));
        if (
          after.preview.comment !== comment ||
          after.preview.privateMark !== preview.privateMark ||
          after.rating !== rating ||
          after.foldcollect !== foldcollect ||
          after.tags !== tags
        )
          throw unknown();
      } catch {
        throw new Error(
          "未确认豆瓣短评的最终状态，请先到豆瓣核对，不会自动重试。",
        );
      }
      return { changed: true, privateMark: preview.privateMark };
    },
  );
}
