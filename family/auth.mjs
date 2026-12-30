// The browser talks only to same-origin functions. Never persist an Auth
// session in JS-readable storage or echo Supabase error bodies.
export class SiteError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const unauth = () => new SiteError(401, "登录已过期，请重新登录。");
const down = () => new SiteError(503, "云端暂时无法连接，请稍后重试。");
const invalid = () => new SiteError(400, "请检查输入后重试。");
const expired = () =>
  new SiteError(400, "邀请链接已使用或过期，请联系邀请人重新生成。");
function address(value) {
  if (
    typeof value !== "string" ||
    value.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  )
    throw invalid();
  return value.trim().toLowerCase();
}
function password(value) {
  if (
    typeof value !== "string" ||
    value.length < 10 ||
    value.length > 128 ||
    !value.trim()
  )
    throw new SiteError(400, "请使用 10 至 128 位密码。");
  return value;
}
function readCookie(req, name) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1);
}
const access = "__Host-fb-a",
  refresh = "__Host-fb-r";
function cookies(res, session) {
  const write = (name, value, age) =>
    name +
    "=" +
    (value || "") +
    "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
    (value ? age : 0);
  res.setHeader("Set-Cookie", [
    write(
      access,
      session?.access_token,
      Math.max(1, (session?.expires_in || 3600) - 75),
    ),
    write(refresh, session?.refresh_token, 60 * 60 * 24 * 30),
  ]);
}

export function supabaseGateway({
  url = process.env.SUPABASE_URL,
  publicKey = process.env.SUPABASE_PUBLISHABLE_KEY,
  secret = process.env.SUPABASE_SECRET_KEY,
  request = fetch,
} = {}) {
  async function call(
    path,
    {
      token,
      body,
      privileged = false,
      method = body ? "POST" : "GET",
      fail,
    } = {},
  ) {
    const apikey = privileged ? secret : publicKey;
    if (!apikey || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))
      throw down();
    let r;
    try {
      r = await request(url + path, {
        method,
        headers: {
          apikey,
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(16000),
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw down();
    }
    if (r.status === 429) throw new SiteError(429, "操作太频繁，请稍后再试。");
    if (r.status >= 500) throw down();
    if (!r.ok) {
      if (fail) throw fail;
      if ([401, 403].includes(r.status)) throw unauth();
      throw down();
    }
    if (r.status === 204) return null;
    try {
      return await r.json();
    } catch {
      throw down();
    }
  }
  const auth = (path, opts) => call("/auth/v1/" + path, opts);
  const rpc = (name, token, body = {}) =>
    call("/rest/v1/rpc/framebound_" + name, { token, body });
  async function identity(token) {
    if (!token) throw unauth();
    const user = await rpc("identity", token);
    if (!user?.id || !["owner", "member"].includes(user.role)) throw unauth();
    return { user, token };
  }

  async function session(req, res) {
    const token = readCookie(req, access);
    if (token) {
      try {
        return await identity(token);
      } catch (e) {
        if (e.status !== 401) throw e;
      }
    }
    const refresh_token = readCookie(req, refresh);
    if (!refresh_token) throw unauth();
    const next = await auth("token?grant_type=refresh_token", {
      body: { refresh_token },
      fail: unauth(),
    });
    const member = await identity(next.access_token);
    cookies(res, next);
    return member;
  }
  async function issue(email, role = "member") {
    const invitation = await auth("admin/generate_link", {
      privileged: true,
      body: { type: "invite", email: address(email) },
      fail: new SiteError(409, "这个邮箱已有账号，或暂时不能生成邀请。"),
    });
    if (
      !invitation?.id ||
      !invitation.hashed_token ||
      invitation.email_confirmed_at
    )
      throw down();
    // Only the server issues roles. An unconfirmed invite can't read the library.
    await auth("admin/users/" + invitation.id, {
      privileged: true,
      method: "PUT",
      body: { app_metadata: { framebound: role } },
    });
    return invitation.hashed_token;
  }
  async function enter(op, body, res) {
    const pass = password(body.password);
    let login;
    if (op === "accept") {
      if (!/^[a-zA-Z0-9_-]{32,180}$/.test(body.invite || "")) throw expired();
      login = await auth("verify", {
        body: { type: "invite", token_hash: body.invite },
        fail: expired(),
      });
      await identity(login.access_token);
      await auth("user", {
        token: login.access_token,
        method: "PUT",
        body: { password: pass },
        fail: new SiteError(400, "密码未设置成功，请联系管理员。"),
      });
    } else {
      login = await auth("token?grant_type=password", {
        body: { email: address(body.email), password: pass },
        fail: new SiteError(401, "邮箱或密码不正确，或邀请尚未激活。"),
      });
    }
    const { user } = await identity(login.access_token);
    cookies(res, login);
    return { user };
  }
  async function logout(req, res) {
    try {
      const { token } = await session(req, res);
      await auth("logout?scope=local", { token, method: "POST" });
    } catch (e) {
      if (e.status !== 401) throw e;
    } finally {
      cookies(res, null);
    }
    return { ok: true };
  }
  async function read({ token }, head = false) {
    const [row] = await call(
      "/rest/v1/framebound_libraries?select=revision,changed_at" +
        (head ? "" : ",document"),
      { token },
    );
    return row || { revision: 0 };
  }
  async function save({ token }, expected, snapshot) {
    const revision = await rpc("save", token, { expected, snapshot });
    if (!revision) throw new SiteError(409, "另一台设备已更新了片库。");
    return { revision };
  }
  return { session, enter, logout, read, save, issue };
}
