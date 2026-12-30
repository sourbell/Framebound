import {
  ArrowRight,
  ArrowsClockwise,
  CaretDown,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { active, hosted, library } from "./runtime.js";
import { getDraft } from "./checkpoint.js";
import { Credits } from "./Posters.jsx";
import { Member } from "./Member.jsx";

function progressText(p) {
  if (!p) return "正在连接豆瓣公开片单…";
  const title = p.list === "wish" ? "想看" : "看过";
  const type =
    p.category === "movie" ? "电影" : p.category === "tv" ? "剧集" : "";
  return [
    title,
    type,
    "第 " + p.page + (p.total ? " / " + p.total : "") + " 页",
  ]
    .filter(Boolean)
    .join(" · ");
}
function stateText(job) {
  switch (job.state) {
    case "reading":
      return progressText(job.progress);
    case "review":
      return "有 " + job.removed.length + " 条记录需要核对";
    case "stopped":
      return "同步已停止";
    case "error":
      return "同步未完成";
    default:
      return "公开片单";
  }
}

function tally(data) {
  const n = data.unavailable;
  return (n?.collect || 0) + (n?.wish || 0);
}
export function Notice({ job, data, open }) {
  const n = tally(data);
  if (job.state === "done" && !n) return null;
  return (
    <button className="family-banner" onClick={open}>
      <span>
        {job.state === "done"
          ? "已同步公开记录 · 豆瓣另有 " + n + " 条未展示"
          : stateText(job)}
      </span>
      <span>
        {job.state === "done" ? "查看详情" : "查看进度"}{" "}
        <ArrowRight size={17} />
      </span>
    </button>
  );
}
export function Trigger({ open, job }) {
  return (
    <button
      className="family-trigger"
      aria-label={"我的片库与同步 · " + active}
      title={active + (hosted ? " · 账号与同步" : " · 同步与切换片库")}
      aria-haspopup="dialog"
      onClick={open}
    >
      {job.state === "reading" ? (
        <ArrowsClockwise size={22} />
      ) : (
        <UserCircle size={23} />
      )}
      <span>{active}</span>
      <CaretDown size={13} />
    </button>
  );
}

function Counts({ data }) {
  return (
    <>
      <dl className="family-counts">
        {[
          ["看过", data.synced.length, data.unavailable?.collect ?? 0],
          ["想看", data.syncedWishes.length, data.unavailable?.wish ?? 0],
        ].map(([label, count, missing]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {count.toLocaleString("zh-CN")}
              <small> / {(count + missing).toLocaleString("zh-CN")}</small>
            </dd>
            <dt>{missing ? missing + " 条未展示" : "已全部读取"}</dt>
          </div>
        ))}
      </dl>
      <p>
        已读条数 / 豆瓣公开页标注总数。
        {tally(data) > 0 && "未展示的条目没有可读取的详情，未计入收藏。"}
      </p>
      <p>
        上次同步：
        {new Date(data.syncedAt).toLocaleString("zh-CN", {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </p>
    </>
  );
}

export function Status({ job, data, choose, refresh, stop, browse, decide }) {
  const p = job.progress;
  const first = !data.syncedAt;
  const resumable =
    hosted &&
    ["error", "stopped"].includes(job.state) &&
    getDraft(library).pages.length > 0;
  const Heading = browse ? "h1" : "h2";
  return (
    <div className="family-status">
      {browse ? (
        <div className="family-name">
          <UserCircle size={21} />
          {active}
        </div>
      ) : (
        <div className="family-caption">我的片库 · 家庭版</div>
      )}
      <Heading>
        {browse
          ? job.state === "reading"
            ? "正在同步片库"
            : stateText(job)
          : active}
      </Heading>
      {!first && <Counts data={data} />}
      {job.state === "reading" ? (
        <>
          <div role="status" className="family-position">
            <span>{progressText(p)}</span>
            {p && <b>已读 {p.count} 条</b>}
          </div>
          <progress
            aria-label="当前片单读取进度"
            value={p?.expected ? p.count : undefined}
            max={p?.expected || 1}
          />
          <p>
            两份片单都读完才会更新。首次同步可能需要几分钟，可以先浏览榜单。
            {hosted && "请保留此标签页。中断后可在此浏览器内继续。"}
          </p>
          <div className="family-actions">
            {browse && (
              <button className="family-main" onClick={browse}>
                先逛书架 <ArrowRight size={19} />
              </button>
            )}
            <button onClick={stop}>停止同步</button>
          </div>
        </>
      ) : job.state === "review" ? (
        <>
          <details open>
            <summary>{stateText(job)}</summary>
            <p>
              以下条目在公开页中消失或改变了状态。更新会替换上次同步的片单，私人札记仍保留。
            </p>
            <ul>
              {job.removed.map((item) => (
                <li key={item.id}>
                  {item.title} {item.year}
                </li>
              ))}
            </ul>
          </details>
          <div className="family-actions">
            <button className="family-main" onClick={() => decide(false)}>
              保留原片库
            </button>
            <button onClick={() => decide(true)}>确认更新</button>
          </div>
        </>
      ) : (
        <>
          {job.state !== "done" && (
            <p role="alert">
              {job.error || stateText(job)}
              {!first && " 上次的片库已保留。"}
            </p>
          )}
          {resumable && (
            <p>
              已保留本次读取进度，6
              小时内可核对后继续。如果豆瓣限制访问，请稍后再试。
            </p>
          )}
          <div className="family-actions">
            <button className="family-main" onClick={refresh}>
              <ArrowsClockwise size={20} />
              {resumable
                ? "继续同步"
                : job.state === "done"
                  ? hosted
                    ? "重新同步豆瓣"
                    : "重新同步"
                  : "再试一次"}
            </button>
            {browse && <button onClick={browse}>先逛书架</button>}
          </div>
        </>
      )}
      {hosted ? (
        <Member />
      ) : (
        <button onClick={choose} className="family-switch">
          <Users size={19} /> 切换片库
        </button>
      )}
      <p className="family-note">
        只读取公开记录，不会写回豆瓣。
        {hosted ? "片库和札记仅在你的账号下同步。" : "札记保存在此浏览器。"}
      </p>
      <Credits />
    </div>
  );
}
