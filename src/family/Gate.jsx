import { lazy, Suspense, useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeSlash,
  CloudCheck,
} from "@phosphor-icons/react";
import { Entrance } from "./Foyer.jsx";
import { accountId } from "./account.js";
import { emptyDocument, legacyDocuments } from "./document.js";
import {
  authRequest,
  libraryRequest,
  startCloud,
  bindAccount,
  cloud,
} from "./cloud.js";
import { signOut, CloudBanner, watchCloud } from "./Member.jsx";
import "./member.css";
const Family = lazy(() =>
  import("./Household.jsx").then(({ Family }) => ({ default: Family })),
);
const fragment = new URLSearchParams(location.hash.slice(1));
const invite = fragment.get("invite");
if (invite) history.replaceState(null, "", location.pathname);

function Waiting() {
  return (
    <Entrance>
      <p role="status" className="opening">
        <CloudCheck size={24} />
        正在打开片库…
      </p>
    </Entrance>
  );
}
function Login({ error: initial, ready }) {
  const [working, busy] = useState(false);
  const [error, warn] = useState(initial);
  const [visible, show] = useState(false);
  const [joining, join] = useState(!!invite);
  const password = useRef(null);
  async function submit(event) {
    event.preventDefault();
    if (working) return;
    const form = new FormData(event.currentTarget);
    busy(true);
    warn("");
    try {
      const { user } = await authRequest({
        ...(joining
          ? { op: "accept", invite }
          : { op: "login", email: form.get("email") }),
        password: form.get("password"),
      });
      if (joining) history.replaceState(null, "", "#saved");
      localStorage.setItem("framebound.cloud.session", user.id);
      await ready(user);
    } catch (e) {
      warn(e.message);
      password.current?.focus();
    } finally {
      busy(false);
    }
  }
  return (
    <Entrance>
      <h1>{joining ? "接受邀请" : "登录帧藏"}</h1>
      <p>
        {joining
          ? "为受邀邮箱设置密码，之后就能在其他设备上登录。"
          : "回到你的私人片库。"}
      </p>
      <form className="member-form" onSubmit={submit}>
        {!joining && (
          <>
            <label htmlFor="email">邮箱</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="受邀邮箱"
              required
              autoCapitalize="none"
              spellCheck={false}
            />
          </>
        )}
        <label htmlFor="password">{joining ? "设置密码" : "密码"}</label>
        <div className="member-pass">
          <input
            ref={password}
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete={joining ? "new-password" : "current-password"}
            minLength={10}
            maxLength={128}
            required
            placeholder={joining ? "至少 10 位" : "输入密码"}
            aria-describedby={error ? "member-error" : undefined}
            onChange={() => warn("")}
          />
          <button
            type="button"
            onClick={() => show(!visible)}
            aria-label={visible ? "隐藏密码" : "显示密码"}
          >
            {visible ? <EyeSlash /> : <Eye />}
          </button>
        </div>
        {error && (
          <p role="alert" id="member-error">
            {error}
          </p>
        )}
        <button className="family-main" disabled={working}>
          {working ? "正在验证…" : joining ? "设置密码并进入" : "进入片库"}
          <ArrowRight size={20} />
        </button>
      </form>
      {joining ? (
        <button
          className="member-link"
          onClick={() => {
            join(false);
            warn("");
            password.current.value = "";
          }}
        >
          <ArrowLeft />
          使用已有账号
        </button>
      ) : (
        <p className="foyer-local">
          仅限邀请加入。首次使用，请打开管理员发给你的邀请链接。
        </p>
      )}
    </Entrance>
  );
}

function Connect({ done }) {
  const [error, warn] = useState(""),
    [working, busy] = useState(false);
  const [copies] = useState(() => {
    if (cloud.user.role !== "owner") return [];
    try {
      return legacyDocuments(localStorage);
    } catch {
      return [];
    }
  });
  async function open(value) {
    if (working) return;
    busy(true);
    warn("");
    try {
      const entry =
        typeof value === "string" ? emptyDocument(accountId(value)) : value;
      if (!(await cloud.create(entry))) {
        throw Error(cloud.info().message || "片库已变动，请刷新后继续。");
      }
      if (entry.personal.syncedAt) history.replaceState(null, "", "#saved");
      done();
    } catch (e) {
      warn(e.message);
    } finally {
      busy(false);
    }
  }
  return (
    <Entrance>
      <h1>打开你的片库</h1>
      <p className="member-email">{cloud.user.email}</p>
      {copies.length > 0 && (
        <div className="foyer-members">
          {copies.map((copy) => (
            <button
              key={copy.account}
              disabled={working}
              onClick={() => open(copy)}
            >
              <span>
                导入本机的 {copy.account} ·{" "}
                {copy.personal.synced.length +
                  copy.personal.syncedWishes.length}{" "}
                条
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          open(new FormData(e.currentTarget).get("person"));
        }}
      >
        <label htmlFor="person">豆瓣 ID 或个人主页链接</label>
        <input
          id="person"
          name="person"
          autoComplete="off"
          autoCapitalize="none"
          placeholder="输入 ID，或粘贴完整链接"
          required
        />
        {error && <p role="alert">{error}</p>}
        <p>只读取公开的看过和想看，不会写回豆瓣。请确认这是你要关联的 ID。</p>
        <button type="submit" disabled={working} className="family-main">
          {working ? "正在保存…" : "关联并同步"}
          <ArrowRight />
        </button>
      </form>
      <button
        className="member-link"
        onClick={() => signOut().catch((e) => warn(e.message))}
      >
        退出登录
      </button>
    </Entrance>
  );
}

export function Gate() {
  const [step, go] = useState(invite ? "login" : "waiting");
  const [error, warn] = useState("");
  // Following an invitation in an existing Framebound tab only changes its
  // fragment. Start a new, isolated lifetime rather than retaining that user.
  useEffect(() => {
    const changed = () => {
      if (location.hash.startsWith("#invite=")) location.reload();
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  async function attach(user, live = () => true) {
    go("waiting");
    try {
      const remote = await libraryRequest(user.id, { op: "read" });
      if (!live()) return;
      const connection = startCloud({
        user,
        remote,
        storage: localStorage,
        onExpired: () => location.reload(),
      });
      bindAccount(connection);
      go(connection.document ? "open" : "connect");
    } catch (e) {
      if (!live()) return;
      warn(
        e.name === "QuotaExceededError"
          ? "浏览器空间不足，请腾出空间后重试。"
          : e.message,
      );
      go(e.status === 401 ? "login" : "error");
    }
  }
  useEffect(() => {
    if (invite) return;
    let live = true;
    authRequest({ op: "session" })
      .then(({ user }) => {
        if (live) attach(user, () => live);
      })
      .catch((e) => {
        if (live) {
          if (e.status !== 401) warn(e.message);
          go(e.status === 401 ? "login" : "error");
        }
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (step === "open" || step === "connect") return watchCloud(cloud);
  }, [step]);
  if (step === "error")
    return (
      <Entrance>
        <h1>片库暂时打不开</h1>
        <p role="alert">{error}</p>
        <div className="family-actions">
          <button className="family-main" onClick={() => location.reload()}>
            重新连接
          </button>
          <button onClick={() => signOut().catch((e) => warn(e.message))}>
            退出登录
          </button>
        </div>
      </Entrance>
    );
  if (step === "login") return <Login ready={attach} error={error} />;
  if (step === "connect") return <Connect done={() => go("open")} />;
  if (step === "open")
    return (
      <Suspense fallback={<Waiting />}>
        <CloudBanner />
        <Family />
      </Suspense>
    );
  return <Waiting />;
}
