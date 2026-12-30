import { test } from "node:test";
import assert from "node:assert/strict";
import { hostedHandler } from "../family/hosted-api.mjs";
import { SiteError, supabaseGateway } from "../family/auth.mjs";
import {
  emptyDocument,
  personalKey,
  checkDocument,
  legacyDocuments,
  viewKey,
} from "../src/family/document.js";
import { startCloud, cacheKey } from "../src/family/cloud.js";
import { libraryFor } from "../src/family/library.js";

function memory() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, s) => items.set(key, s),
    removeItem: (key) => items.delete(key),
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i],
  };
}
const id = "user-a",
  account = "same-account";
function sample(note = "original") {
  const d = emptyDocument(account);
  d.personal.synced = [
    { id: "101", title: "电影甲", date: "2025-01-01", medium: "film" },
  ];
  d.personal.syncedWishes = [{ id: "102", title: "电影乙" }];
  d.personal.local = [{ key: "re", id: "101", note }];
  d.personal.syncedAt = Date.now();
  d.personal.subjectTypes = { 101: "film" };
  d.posters["poster.v2:101"] = { path: "/sample.jpg", manual: true };
  return d;
}
function server() {
  const rows = new Map();
  let offline = false;
  async function request(uid, body) {
    if (offline) throw Error("offline");
    const current = rows.get(uid) ?? { revision: 0 };
    if (body.op === "head") return { revision: current.revision };
    if (body.op === "read") return structuredClone(current);
    if (current.revision !== body.expected)
      throw new SiteError(409, "conflict");
    const next = {
      revision: current.revision + 1,
      document: structuredClone(body.document),
    };
    rows.set(uid, next);
    return { revision: next.revision };
  }
  function connect(uid = id, store = memory(), opts = {}) {
    return startCloud({
      user: { id: uid },
      storage: store,
      remote: structuredClone(rows.get(uid) || { revision: 0 }),
      request,
      delay: 60000,
      ...opts,
    });
  }
  return { connect, request, rows, online: (value) => (offline = !value) };
}
const library = (c) => libraryFor(c.document.account, c.store);
const note = (c) => library(c).read().local[0].note;
function edit(c, value) {
  const lib = library(c),
    data = lib.read();
  data.local[0].note = value;
  lib.settings.setItem(personalKey, JSON.stringify(data));
}
test("迁移只取所选片库的完整文档，不上传登录、同步草稿，旧本机副本不变", () => {
  const d = sample(),
    storage = memory(),
    lib = libraryFor(account, storage);
  storage.setItem("framebound.family.members", JSON.stringify([account]));
  lib.settings.setItem(personalKey, JSON.stringify(d.personal));
  lib.settings.setItem(
    "poster.v2:101",
    JSON.stringify(d.posters["poster.v2:101"]),
  );
  lib.settings.setItem("sync.draft.v1", "SECRET");
  lib.settings.setItem("unrelated", "SECRET");
  assert.deepEqual(legacyDocuments(storage), [d]);
  assert.equal(lib.read().local[0].note, "original");
  assert.throws(() => checkDocument({ ...d, account: "different" }));
  assert.throws(() => checkDocument({ ...d, posters: { token: "a" } }));
});
test("两设备共享豆瓣记录、手选海报、分类、札记和筛选；同豆瓣 ID 不同成员不串位", async () => {
  const s = server(),
    sameBrowser = memory(),
    a = s.connect(id, sameBrowser);
  await a.create(sample());
  assert.equal(a.info().revision, 1);
  edit(a, "new note");
  a.saveView({ filters: { year: "1998", query: "not synced" }, page: 1 });
  await a.flush();
  const b = s.connect();
  assert.equal(note(b), "new note");
  assert.deepEqual(b.view, { filters: { year: "1998" }, page: 0 });
  assert.deepEqual(b.document.posters, a.document.posters);
  assert.deepEqual(library(b).read().subjectTypes, { 101: "film" });
  const c = s.connect("user-b", sameBrowser);
  assert.equal(c.document, undefined);
  await c.create(sample("another person"));
  assert.equal(note(s.connect()), "new note");
  assert.equal(note(s.connect("user-b")), "another person");
  for (const device of [a, b, c]) device.stop();
});

test("网络中断再打开仍保留未上传的札记；部分豆瓣页只留本机", async () => {
  const s = server(),
    store = memory(),
    a = s.connect(id, store);
  await a.create(sample());
  s.online(false);
  edit(a, "offline");
  library(a).settings.setItem("sync.draft.v1", "SECRET");
  assert.equal(await a.flush(), false);
  assert.equal(a.info().status, "offline");
  a.stop();
  s.online(true);
  const b = s.connect(id, store);
  assert.equal(note(b), "offline");
  await b.flush();
  b.stop();
  assert.equal(note(s.connect()), "offline");
  assert.ok(!JSON.stringify(s.rows.get(id)).includes("SECRET"));
  assert.equal(JSON.parse(store.getItem(cacheKey(id))).dirty, false);
});
test("同时编辑时不静默覆盖，选择任一版均保留另一份备份", async () => {
  for (const keep of [true, false]) {
    const s = server(),
      a = s.connect();
    await a.create(sample());
    const b = s.connect(),
      c = s.connect();
    edit(a, "on phone");
    edit(b, "on laptop");
    await a.flush();
    assert.equal(await b.flush(), false);
    assert.equal(b.info().status, "conflict");
    await c.check();
    assert.equal(c.info().status, "newer");
    assert.equal(note(s.connect()), "on phone");
    await b.resolve(keep);
    assert.equal(note(s.connect()), keep ? "on laptop" : "on phone");
    assert.equal(
      b.backup().document.personal.local[0].note,
      keep ? "on phone" : "on laptop",
    );
    a.stop();
    b.stop();
    c.stop();
  }
});
test("保存途中再编辑一次，旧请求不能把新修改标为已同步", async () => {
  const s = server(),
    a = s.connect();
  await a.create(sample());
  let unlock;
  const blocked = new Promise((r) => (unlock = r));
  const b = s.connect(id, memory(), {
    request: async (...args) => {
      await blocked;
      return s.request(...args);
    },
  });
  edit(b, "first");
  const writing = b.flush();
  edit(b, "second");
  unlock();
  await writing;
  assert.equal(b.info().dirty, true);
  await b.flush();
  assert.equal(note(s.connect()), "second");
  b.stop();
  a.stop();
});

async function invoke(
  path,
  body,
  gateway,
  method = "POST",
  origin = "https://framebound.example",
) {
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    writeHead(n) {
      this.status = n;
    },
    end(data) {
      this.data = data ? JSON.parse(data) : {};
    },
  };
  await hostedHandler({
    gateway,
    page: () => assert.fail("no page"),
    loadImage: () => assert.fail("no art"),
    posterAPI: () => assert.fail("no poster"),
  })(
    {
      url: "/api/" + path,
      body,
      method,
      headers: {
        host: "framebound.example",
        origin,
        "content-type": "application/json",
      },
    },
    res,
  );
  return res;
}
test("未登录不能调用片库、同步、海报、图片或邀请接口；禁止跨站调用", async () => {
  const gateway = {
    session: () => {
      throw new SiteError(401, "expired");
    },
  };
  for (const [path, method] of [
    ["library"],
    ["page"],
    ["posters"],
    ["art/cover.jpg", "GET"],
    ["auth"],
  ]) {
    const r = await invoke(path, { op: "invite" }, gateway, method);
    assert.equal(r.status, 401);
    assert.equal(r.headers["Cache-Control"], "private, no-store");
  }
  assert.equal(
    (
      await invoke(
        "auth",
        { op: "login" },
        gateway,
        "POST",
        "https://elsewhere.example",
      )
    ).status,
    403,
  );
});
test("仅管理员可邀请；浏览器切换账号的旧标签页不能写入新账号", async () => {
  const gateway = { session: async () => ({ user: { id, role: "member" } }) };
  assert.equal(
    (await invoke("auth", { op: "invite", owner: id }, gateway)).status,
    403,
  );
  assert.equal(
    (
      await invoke(
        "library",
        { op: "save", owner: "user-b", expected: 0, document: sample() },
        gateway,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await invoke(
        "library",
        { op: "save", owner: id, expected: 1, document: {} },
        gateway,
      )
    ).status,
    400,
  );
  const r = await invoke(
    "auth",
    { op: "invite", owner: id },
    {
      session: async () => ({ user: { id, role: "owner" } }),
      issue: async () => "one-time",
    },
  );
  assert.deepEqual(r.data, { invite: "one-time" });
});
test("登录凭证只通过 HttpOnly Cookie 传递，后续读写使用用户令牌而不是管理员密钥", async () => {
  const calls = [];
  const gateway = supabaseGateway({
    url: "https://test.supabase.co",
    publicKey: "public",
    secret: "secret",
    request: async (url, opts) => {
      calls.push([
        new URL(url).pathname,
        opts.headers.apikey,
        opts.headers.Authorization,
      ]);
      if (url.includes("grant_type"))
        return Response.json({
          access_token: "ACCESS",
          refresh_token: "REFRESH",
          expires_in: 3600,
        });
      if (url.endsWith("identity"))
        return Response.json({ id, role: "member" });
      if (url.endsWith("save")) return Response.json(2);
      return Response.json([]);
    },
  });
  const r = await invoke(
    "auth",
    { op: "login", email: "a@example.com", password: "sufficient test" },
    gateway,
  );
  assert.deepEqual(r.data, { user: { id, role: "member" } });
  for (const cookie of r.headers["Set-Cookie"])
    assert.match(cookie, /Path=\/; HttpOnly; Secure; SameSite=Lax/);
  const member = await gateway.session(
    { headers: { cookie: "__Host-fb-r=REFRESH" } },
    r,
  );
  await gateway.read(member);
  await gateway.save(member, 1, sample());
  assert.ok(calls.every(([, key]) => key === "public"));
  assert.ok(
    calls
      .filter(([path]) => path.startsWith("/rest"))
      .every(([, , v]) => v === "Bearer ACCESS"),
  );
});
