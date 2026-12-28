import { useState } from "react";
import { ArrowUpRight, X } from "@phosphor-icons/react";
import { label } from "./collection.js";

export function FirstSync({ task, open }) {
  const { phase, status, watched, wishes, dismiss } = task;
  const running = phase === "reading" || phase === "checking";
  return (
    <aside className="mark-feedback first-sync" aria-label="首次同步豆瓣">
      <span role="status">
        {phase === "checking"
          ? "正在确认豆瓣账号…"
          : phase === "reading"
            ? status
            : phase === "ready"
              ? `已读取 ${watched.length} 条「看过」、${wishes.length} 条「想看」`
              : phase === "guest"
                ? "登录豆瓣后，可同步「看过」和「想看」。"
                : task.error}
      </span>
      {running ? (
        <button onClick={dismiss}>停止同步</button>
      ) : (
        <>
          <button onClick={open}>
            {phase === "ready"
              ? "查看并导入"
              : phase === "guest"
                ? "登录与同步"
                : "手动同步"}
          </button>
          <button aria-label="关闭首次同步提示" onClick={dismiss}>
            <X size={18} />
          </button>
        </>
      )}
    </aside>
  );
}

export function MarkToggle({ checked, onChange, hint }) {
  return (
    <label className="mark-toggle">
      <input
        type="checkbox"
        role="switch"
        aria-label="同时标记到豆瓣"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        同时标记到豆瓣<small>{hint}</small>
      </span>
    </label>
  );
}

export function WishConfirm({
  film,
  wished,
  account,
  cancel,
  submit,
  syncWish,
}) {
  const [sync, setSync] = useState(true);
  if (syncWish) {
    return (
      <>
        <div className="eyebrow">我的片单 · 已想看</div>
        <h2>{label(film)}</h2>
        <p>
          帧藏已保存这部电影，豆瓣标记尚未确认。同步时会先核对账号「{account}
          」的想看状态，已有标记不会重复提交。新标记仅自己可见。
        </p>
        <div className="footer wish-recovery">
          <button className="delete" onClick={() => submit(false)}>
            移出帧藏
          </button>
          <button onClick={cancel}>返回</button>
          <button className="primary" onClick={syncWish}>
            同步想看到豆瓣
          </button>
        </div>
      </>
    );
  }
  const action = wished ? "取消想看" : "加入想看";
  return (
    <>
      <div className="eyebrow">我的片单</div>
      <h2>{action}</h2>
      <p>
        {label(film)}　/　{film.poll?.year ?? film.year}
      </p>
      <MarkToggle
        checked={sync}
        onChange={setSync}
        hint={
          sync
            ? account +
              (wished
                ? " · 仅撤销想看，不删除看过或短评。"
                : " · 仅自己可见，不发广播。")
            : "这次只修改帧藏。"
        }
      />
      <div className="footer">
        <button onClick={cancel}>返回</button>
        <button className="primary" onClick={() => submit(sync)}>
          {action}
        </button>
      </div>
    </>
  );
}

// Reload the host document too: refreshing just the extension iframe would
// leave the disconnected Douban content script in place.
export function Reconnect({ onClick }) {
  return (
    <a
      className="underline"
      href="https://movie.douban.com/framebound"
      target="_top"
      rel="noreferrer"
      onClick={onClick}
    >
      刷新并重新连接
    </a>
  );
}

export function MarkFeedback({ status, retry, dismiss, rememberFilm }) {
  const { busy, error, job, reload } = status;
  return (
    <div className="mark-feedback" role={error ? "alert" : "status"}>
      <span>
        《{job.title}》已存到帧藏。
        {busy
          ? "正在核对豆瓣标记…"
          : reload
            ? "连接已断开，豆瓣标记尚未确认。" +
              (job.interest === "wish"
                ? "刷新后点「已想看」可单独同步。"
                : "请到豆瓣条目核对。")
            : error}
      </span>
      {!busy && (
        <>
          <a
            href={"https://movie.douban.com/subject/" + job.id + "/"}
            target="_blank"
            rel="noopener noreferrer"
          >
            豆瓣条目 <ArrowUpRight size={15} />
          </a>
          {reload ? (
            <Reconnect onClick={rememberFilm} />
          ) : (
            retry && <button onClick={retry}>重试</button>
          )}
          <button aria-label="关闭同步提示" onClick={dismiss}>
            <X size={18} />
          </button>
        </>
      )}
    </div>
  );
}
