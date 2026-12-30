import { useEffect, useState } from "react";
import {
  CloudCheck,
  CloudWarning,
  UserPlus,
  SignOut,
  Copy,
} from "@phosphor-icons/react";
import { authRequest, cloud, cacheKey } from "./cloud.js";

export async function signOut() {
  if (cloud?.info().dirty && !(await cloud.flush()))
    throw Error("还有修改未同步。请先处理冲突或重试，避免丢失本机修改。");
  await authRequest({ op: "logout" });
  cloud?.stop();
  localStorage.setItem("framebound.cloud.session", "logout:" + Date.now());
  location.replace("/");
}
export function watchCloud(c) {
  function check() {
    if (document.visibilityState === "visible") c.check();
  }
  const interval = setInterval(check, 90000);
  function storage({ key, newValue }) {
    if (key === "framebound.cloud.session" && newValue !== c.user.id) {
      c.stop();
      location.reload();
    } else if (key === cacheKey(c.user.id)) check();
  }
  function leave() {
    if (c.info().dirty) c.flush();
  }
  function visibility() {
    if (document.hidden) leave();
    else check();
  }
  function pageshow(event) {
    if (event.persisted) location.reload();
  }
  const events = {
    storage,
    online: check,
    focus: check,
    pagehide: leave,
    pageshow,
  };
  for (const [name, fn] of Object.entries(events))
    window.addEventListener(name, fn);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    clearInterval(interval);
    for (const [name, fn] of Object.entries(events))
      window.removeEventListener(name, fn);
    document.removeEventListener("visibilitychange", visibility);
  };
}
function useSync() {
  const [state, set] = useState(() => cloud.info());
  useEffect(() => {
    set(cloud.info());
    return cloud.subscribe(() => set(cloud.info()));
  }, []);
  return state;
}
function download(doc) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(doc)], { type: "application/json" }),
  );
  link.href = url;
  link.download =
    "Framebound-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CloudBanner() {
  const { status, message, dirty } = useSync();
  const [error, warn] = useState(""),
    [waiting, busy] = useState(false);
  if (!["conflict", "newer", "offline"].includes(status)) return null;
  async function resolve(keep) {
    warn("");
    busy(true);
    try {
      if (await cloud.resolve(keep)) {
        if (!keep) location.reload();
      } else warn("同步未完成，请重试。");
    } catch (e) {
      warn(e.message);
    } finally {
      busy(false);
    }
  }
  const failed = status === "offline",
    conflict = status === "conflict";
  return (
    <aside className="cloud-alert" aria-label="片库同步" role="status">
      <strong>
        <CloudWarning size={20} />
        {failed
          ? dirty
            ? "修改仅保存在此设备"
            : "暂时无法检查更新"
          : "其他设备已更新片库"}
      </strong>
      {conflict && (
        <p>本机也有修改。请选择要保留的版本，另一份会备份在此浏览器。</p>
      )}
      {(error || message) && <p role="alert">{error || message}</p>}
      <div>
        {failed ? (
          <button onClick={() => cloud.check()}>重新连接</button>
        ) : (
          <>
            <button disabled={waiting} onClick={() => resolve(false)}>
              {conflict ? "使用云端版" : "载入更新"}
            </button>
            {conflict && (
              <>
                <button disabled={waiting} onClick={() => resolve(true)}>
                  保留本机版
                </button>
                <button onClick={() => download(cloud.document)}>
                  下载本机副本
                </button>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function Invite() {
  const [open, toggle] = useState(false),
    [link, setLink] = useState(""),
    [error, warn] = useState("");
  const [copied, copy] = useState(false),
    [busy, wait] = useState(false);
  async function issue(e) {
    e.preventDefault();
    warn("");
    wait(true);
    try {
      const { invite } = await authRequest({
        op: "invite",
        owner: cloud.user.id,
        email: new FormData(e.currentTarget).get("invitee"),
      });
      setLink(location.origin + "/#invite=" + encodeURIComponent(invite));
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  async function clipboard() {
    try {
      await navigator.clipboard.writeText(link);
      copy(true);
      warn("");
    } catch {
      warn("请选中链接后手动复制。");
    }
  }
  return (
    <>
      <button
        aria-expanded={open}
        className="invite-toggle"
        onClick={() => toggle(!open)}
      >
        <UserPlus size={19} />
        邀请成员
      </button>
      {open &&
        (link ? (
          <div className="invite-entry">
            <label htmlFor="inviteLink">一次性邀请链接</label>
            <input
              id="inviteLink"
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
            />
            <p>1 小时内有效。请仅私发给受邀人，不会自动发送邮件。</p>
            <button type="button" onClick={clipboard}>
              <Copy size={16} />
              {copied ? "已复制" : "复制链接"}
            </button>
            <button
              onClick={() => {
                setLink("");
                copy(false);
                warn("");
              }}
            >
              邀请其他人
            </button>
          </div>
        ) : (
          <form className="invite-entry" onSubmit={issue}>
            <label htmlFor="invitee">受邀人的邮箱</label>
            <input
              id="invitee"
              type="email"
              name="invitee"
              required
              autoComplete="off"
              placeholder="输入家人的邮箱"
            />
            <p>每位成员拥有独立的片库和札记。请将生成的链接私发给本人。</p>
            <button disabled={busy} className="family-main">
              {busy ? "正在生成…" : "生成邀请链接"}
            </button>
          </form>
        ))}
      {open && error && <p role="alert">{error}</p>}
    </>
  );
}
export function Member() {
  const { status, at, dirty } = useSync();
  const [error, warn] = useState("");
  const backup = cloud.backup();
  return (
    <section className="cloud-member">
      <strong>
        <CloudCheck size={20} />
        帧藏账号
      </strong>
      <p className="member-email">{cloud.user.email}</p>
      <p role="status">
        {
          {
            saved: "已同步到云端",
            saving: "正在保存…",
            pending: "等待同步",
            offline: "云端连接中断",
            conflict: "两台设备都做了修改",
            newer: "其他设备有更新",
          }[status]
        }
        {at &&
          status === "saved" &&
          " · " +
            new Date(at).toLocaleString("zh-CN", {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
      </p>
      <div className="member-actions">
        <button disabled={status === "saving"} onClick={() => cloud.check()}>
          {dirty ? "立即同步" : "检查更新"}
        </button>
        <button onClick={() => signOut().catch((e) => warn(e.message))}>
          <SignOut size={18} />
          退出登录
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {backup && (
        <button onClick={() => download(backup.document)}>
          下载上次冲突备份
        </button>
      )}
      {cloud.user.role === "owner" && <Invite />}
    </section>
  );
}
