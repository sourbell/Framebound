import {
  checkDocument,
  field,
  setField,
  syncKey,
  viewKey,
} from "./document.js";
export const isHosted =
  typeof location !== "undefined" &&
  !["localhost", "127.0.0.1"].includes(location.hostname);
export let cloud = null;
export function bindAccount(data) {
  cloud = data;
}
export function withOwner(body) {
  return cloud ? { ...body, owner: cloud.user.id } : body;
}
export async function requestSite(path, body) {
  try {
    const res = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(40000),
    });
    const result = await res.json().catch(() => null);
    if (!res.ok || !result)
      throw Object.assign(
        Error(
          result?.error ||
            (res.status === 413
              ? "片库超过单次上传限制，本机修改仍保留。"
              : "未能连接云端，请稍后重试。"),
        ),
        { status: res.status },
      );
    return result;
  } catch (e) {
    if (e.status) throw e;
    throw Error("网络暂时不可用，请检查连接后重试。");
  }
}
export const authRequest = (body) => requestSite("auth", body);
export const libraryRequest = (owner, body) =>
  requestSite("library", { ...body, owner });
export const cacheKey = (id) => "framebound.cloud.v1:" + id;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cleanView = (value) => {
  const { filters = {}, page = 0 } = value;
  const { query, ...rest } = filters;
  return { filters: rest, page: query ? 0 : page };
};
export function archiveView(settings) {
  try {
    return cleanView(JSON.parse(settings.getItem(viewKey) || "{}"));
  } catch {
    return cleanView({});
  }
}

// Save the last accepted cloud revision and the dirty document together.
// A failed network request, reload or change of user cannot erase a draft.
export function startCloud({
  user,
  storage,
  remote,
  request = libraryRequest,
  clock = Date.now,
  delay = 1200,
  onExpired = () => {},
}) {
  const key = cacheKey(user.id);
  const local = JSON.parse(storage.getItem(key) || "null");
  let revision = remote.revision,
    doc = remote.document && checkDocument(remote.document);
  let dirty = false,
    status = doc ? "saved" : "empty",
    at = remote.changed_at || null,
    message = "";
  let task = null,
    timer,
    edits = 0,
    alive = true;
  if (local?.dirty) {
    doc = checkDocument(local.document);
    revision = local.revision;
    dirty = true;
    status = revision === remote.revision ? "pending" : "conflict";
  }
  const notify = new Set();
  const api = (body) => request(user.id, body);
  function update(state, text = "") {
    status = state;
    message = text;
    for (const fn of notify) fn();
  }
  function persist(document, current, pending) {
    storage.setItem(
      key,
      JSON.stringify({ document, revision: current, dirty: pending }),
    );
  }
  if (doc && !dirty) persist(doc, revision, false);
  const transient = key + ":device:";
  const prefix = () => "framebound.family.v1:" + doc.account + ":";
  function schedule(ms = delay) {
    clearTimeout(timer);
    if (!alive || status === "conflict" || status === "expired") return;
    timer = setTimeout(flush, ms);
  }
  function commit(next, ms) {
    if (!alive) throw Error("请重新登录。");
    persist(next, revision, true);
    doc = next;
    dirty = true;
    edits++;
    if (status !== "conflict") {
      if (status === "newer") update("conflict");
      else {
        update("pending");
        schedule(ms);
      }
    }
  }
  const store = {
    getItem(full) {
      if (!full.startsWith(prefix())) return null;
      const k = full.slice(prefix().length);
      return syncKey(k) ? field(doc, k) : storage.getItem(transient + full);
    },
    setItem(full, value) {
      if (!full.startsWith(prefix())) throw Error("片库不匹配。");
      const k = full.slice(prefix().length);
      if (!syncKey(k)) return storage.setItem(transient + full, value);
      if (field(doc, k) === value) return;
      const next = {
        ...doc,
        posters: { ...doc.posters },
        preferences: { ...doc.preferences },
      };
      setField(next, k, value);
      commit(
        next,
        k.startsWith("poster.v2:") && !next.posters[k].manual ? 6000 : delay,
      );
    },
    removeItem(full) {
      storage.removeItem(transient + full);
    },
  };

  function failure(e) {
    if (e.status === 401) {
      alive = false;
      update("expired");
      onExpired();
      return;
    }
    if (e.status === 409) {
      update("conflict");
      return;
    }
    update("offline", e.message);
    if (dirty && !e.status) schedule(20000);
  }
  async function flush() {
    clearTimeout(timer);
    if (!alive || status === "conflict" || status === "newer") return false;
    if (task) {
      await task;
      return dirty ? flush() : true;
    }
    if (!dirty) return true;
    const sent = edits,
      document = doc;
    update("saving");
    task = (async () => {
      try {
        const next = await api({
          op: "save",
          expected: revision,
          document: checkDocument(document),
        });
        if (!alive) return false;
        if (next.revision !== revision + 1) throw Error("未能核对新版本。");
        revision = next.revision;
        at = clock();
        dirty = edits !== sent;
        persist(doc, revision, dirty);
        update(dirty ? "pending" : "saved");
        if (dirty) schedule();
        return !dirty;
      } catch (e) {
        failure(e);
        return false;
      }
    })();
    try {
      return await task;
    } finally {
      task = null;
    }
  }
  let checking = false;
  async function check() {
    if (!alive || checking || task || status === "conflict") return;
    if (dirty) return flush();
    checking = true;
    try {
      const head = await api({ op: "head" });
      if (!alive || dirty || task) return;
      if (head.revision > revision) update("newer");
      else if (head.revision === revision) update(doc ? "saved" : "empty");
    } catch (e) {
      if (!dirty) failure(e);
    } finally {
      checking = false;
    }
  }
  async function resolve(keep) {
    if (status !== "conflict" && status !== "newer") return false;
    const before = edits;
    const next = await api({ op: "read" });
    if (!alive || edits !== before || !next.document) return false;
    const remoteDoc = checkDocument(next.document);
    if (keep && remoteDoc.account !== doc?.account)
      throw Error("两个豆瓣 ID 不同，不能覆盖。");
    const saved = keep ? remoteDoc : doc;
    if (saved && dirty)
      storage.setItem(
        key + ":backup",
        JSON.stringify({ document: saved, at: clock() }),
      );
    if (!keep) {
      persist(remoteDoc, next.revision, false);
      dirty = false;
      alive = false;
      return true;
    }
    revision = next.revision;
    update("pending");
    commit(doc);
    return flush();
  }
  const view = doc ? archiveView({ getItem: (k) => field(doc, k) }) : {};
  async function create(document) {
    if (doc || revision !== 0) throw Error("此账号已有关联的片库。");
    commit(checkDocument(document));
    return flush();
  }
  if (dirty && status !== "conflict") schedule();
  return {
    user,
    store,
    view,
    create,
    check,
    flush,
    resolve,
    get document() {
      return doc;
    },
    info: () => ({ status, at, message, dirty, revision }),
    subscribe(fn) {
      notify.add(fn);
      return () => notify.delete(fn);
    },
    saveView(value) {
      if (!doc) return;
      const data = cleanView(value);
      if (!same(view, data)) {
        store.setItem(prefix() + viewKey, JSON.stringify(data));
        Object.assign(view, data);
      }
    },
    backup() {
      return JSON.parse(storage.getItem(key + ":backup") || "null");
    },
    stop() {
      alive = false;
      clearTimeout(timer);
    },
  };
}
