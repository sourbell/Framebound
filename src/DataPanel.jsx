import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Check,
  FileArrowUp,
  ArrowsClockwise,
  CaretLeft,
} from "@phosphor-icons/react";
import {
  importRows,
  pad,
  findFilm,
  filmKey,
  filmFor,
  label,
  stamp,
  library,
  normalize,
  rankLabel,
} from "./collection.js";
import { filterPoll } from "./polls.js";
import { withDoubanLists } from "./doubanSync.js";
import { readLists } from "./useFirstSync.js";
import { Reconnect } from "./DoubanControls.jsx";
import { external } from "./Film.jsx";
import { snapshots } from "./catalogue.js";

import { seriesLibrary, shows } from "./series.js";
import { compareImport } from "./myCollection.js";

function ImportSummary({ data, pending, index }) {
  const { rows, wishes } = pending;
  const changes =
    wishes &&
    (data.synced.length || data.syncedWishes?.length || data.wishes.length)
      ? compareImport(data, rows, wishes, index)
      : null;
  const items = [...rows, ...(wishes ?? [])];
  const series = items.filter((item) => item.medium === "series").length;
  const films = items.filter((item) => item.medium === "film").length;
  return (
    <>
      <p>
        「看过」{rows.length} 条{wishes && "，「想看」" + wishes.length + " 条"}
        。未入榜和待识别的条目也会加入收藏。
        {data.syncedWishes?.length > 0 &&
          wishes &&
          !wishes.length &&
          "确认后会清空上次导入的豆瓣想看列表。"}
      </p>
      {films + series > 0 && (
        <p>
          电影 {films} 条 · 剧集 {series} 条 · 有海报{" "}
          {items.filter((item) => item.poster).length} 条 · 已评分{" "}
          {items.filter((item) => item.myRating).length} 条
        </p>
      )}
      {changes && (
        <p>
          按豆瓣编号核对：看过新增 {changes.addedWatched} 条、减少{" "}
          {changes.missingWatched} 条；想看新增 {changes.addedWishes} 条、减少{" "}
          {changes.missingWishes} 条。
          {changes.addedWishes > 0 &&
            "其中 " + changes.matchedLocal + " 条与本机想看编号一致。"}
        </p>
      )}
      {!!changes?.groups.length && (
        <details className="archive-differences">
          <summary>核对片名与豆瓣编号</summary>
          {changes.groups.map(([name, items]) => (
            <section key={name}>
              <strong>
                {name} · {items.length} 条
              </strong>
              {items.map((item) => (
                <a
                  key={item.id}
                  href={"https://movie.douban.com/subject/" + item.id + "/"}
                  {...external}
                >
                  <span>{item.title}</span>
                  <small>#{item.id} ↗</small>
                </a>
              ))}
            </section>
          ))}
        </details>
      )}
    </>
  );
}

export function DataPanel({
  series,
  archive,
  data,
  profile,
  switchProfile,
  collection,
  catalog,
  index,
  archiveIndex,
  commit,
  bridge,
  firstSync,
  syncControl,
}) {
  const [manualStatus, setStatus] = useState("");
  const poll = index.poll;
  const [error, setError] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const [manualAccount, setAccount] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [checkingAccount, setChecking] = useState(!!bridge);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [manualReading, setReading] = useState(false);
  const active = !!firstSync;
  const reading = firstSync?.phase === "reading" || manualReading;
  const checking = active ? firstSync.phase === "checking" : checkingAccount;
  const account = firstSync?.account || manualAccount;
  const status = firstSync?.status || manualStatus;
  const [view, setView] = useState("home");
  const [picked, setPicked] = useState(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  useEffect(() => {
    setLimit(50);
  }, [picked, query, view]);
  const [manualPreview, setPending] = useState(null);
  const file = useRef();
  const source = useRef();
  const verify = useRef();
  useEffect(() => {
    return () => {
      verify.current?.abort();
      verify.current = null;
    };
  }, [data, active]);
  useEffect(() => {
    let stale = false;
    if (bridge && !active)
      bridge
        .currentUser()
        .then((u) => {
          if (!stale) setAccount(u || "");
        })
        .catch((e) => {
          if (!stale) {
            setError(e.message);
            setDisconnected(e.code === "reload");
          }
        })
        .finally(() => {
          if (!stale) setChecking(false);
        });
    return () => {
      stale = true;
      source.current?.abort();
    };
  }, [bridge, checkAttempt, active]);
  const summarize = (rows, wishes) => {
    const summary = {
      rows,
      wishes,
      firstNotes: rows.filter((row) => row.firstNote).length,
      rewatches: rows.reduce((n, row) => n + (row.rewatches?.length ?? 0), 0),
      damaged: rows.filter((row) => row.rewatchInvalid).length,
      undated: rows.filter((row) => !row.date && !row.firstNote?.date).length,
    };
    if (archive) return summary;
    const next = wishes
      ? withDoubanLists(data, rows, wishes, account, archiveIndex)
      : { ...data, synced: rows };
    const info = series ? seriesLibrary(next) : library(next, index);
    return {
      ...summary,
      wishMatches: series ? info.wishMatches : info.matchedWishes.length,
      matches: series ? info.matches : info.matched.length,
      parts: series ? 0 : info.matched.filter((r) => r.memberKey).length,
      count: series
        ? info.count
        : info.history.size + (poll ? info.memberHistory.size : 0),
    };
  };
  const pending =
    firstSync?.phase === "ready" && !data.account && !data.syncedAt
      ? summarize(firstSync.watched, firstSync.wishes)
      : manualPreview;
  function discard() {
    firstSync?.dismiss();
    setPending(null);
    setError("");
  }
  const sync = async () => {
    setReading(true);
    setError("");
    setStatus("正在读取豆瓣「看过」…");
    source.current = new AbortController();
    try {
      if (!bridge.syncAll) throw Error("请重新加载帧藏扩展，并刷新当前页面。");
      const { watched, wishes } = await readLists(
        bridge,
        account,
        source.current.signal,
        setStatus,
      );
      source.current.signal.throwIfAborted();
      if (!watched.length && data.synced.length)
        throw Error("没有读到「看过」，保留了上一次的记录。");
      setPending(summarize(watched, wishes));
      setStatus("");
    } catch (e) {
      setDisconnected(!source.current.signal.aborted && e.code === "reload");
      setError(
        source.current.signal.aborted
          ? "已停止，本地记录没有变化。"
          : e.message,
      );
      setStatus("");
    } finally {
      setReading(false);
    }
  };
  const loadFile = async (e) => {
    const item = e.target.files?.[0];
    e.target.value = "";
    if (!item) return;
    setError("");
    try {
      if (item.size > 5e6) throw Error("导入文件不能超过 5 MB。");
      setPending(summarize(importRows(await item.text())));
      setStatus("");
    } catch (e) {
      setError(e.message);
    }
  };
  const bind = (n) => {
    commit({ ...data, bindings: { ...data.bindings, [picked.id]: n } });
    setQuery("");
    setPicked(null);
  };
  const personal = profile !== "demo";
  const wishList = view === "matchedWishes" || view === "unmappedWishes";
  const linked = view === "matched" || view === "matchedWishes";
  const wishTotal = data.syncedWishes?.length || 0;
  const partCount = collection.matched.filter((r) => r.memberKey).length;
  const tv =
    series && personal && !pending && !reading ? seriesLibrary(data) : null;
  const wanted = /^#?\d+$/.test(query.trim())
    ? Number(query.trim().replace(/^#/, ""))
    : null;
  const list = picked
    ? poll
      ? filterPoll(catalog, collection, { query })
      : [...catalog, ...index.members.values()].filter(
          (f) =>
            findFilm(f, query) || (f.memberKey && wanted === f.parentSpine),
        )
    : (collection[view] || []).filter(
        (r) =>
          !query ||
          normalize(r.title).includes(normalize(query)) ||
          r.id.includes(query),
      );
  if (view !== "home")
    return (
      <>
        <button
          className="back"
          onClick={() => {
            if (picked) setPicked(null);
            else setView("home");
            setQuery("");
          }}
        >
          <CaretLeft /> {picked ? "返回记录" : "我的数据"}
        </button>
        <h2>
          {picked
            ? "对应哪部影片？"
            : (wishList ? "想看" : "看过") +
              (linked ? " · 已匹配" : " · 未匹配")}
        </h2>
        <p>
          {picked
            ? picked.title + "　" + stamp(picked.date)
            : poll
              ? linked
                ? "选中记录可以更正匹配。更正后，同一部电影在不同片单里共用这条记录。"
                : "这里只对照当前榜单，未上榜的电影也在此列。"
              : linked
                ? "选中记录可以更正对应的影片。套内单片不单独计入 Spine 覆盖。"
                : "这里也包含未入选 CC 的电影。不确定的记录不会自动计入覆盖。"}
        </p>
        <input
          className="lookup"
          type="search"
          aria-label="查找记录"
          placeholder={
            picked
              ? poll
                ? "片名、名次或 CC 编号（如 #147）"
                : "搜索片名或 Spine 编号"
              : "搜索豆瓣片名或条目编号"
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {picked && linked && (
          <button onClick={() => bind(0)} className="accent">
            取消这条匹配
          </button>
        )}
        <div className="matches">
          {list.slice(0, limit).map((r) => (
            <button
              key={r.id || filmKey(r)}
              onClick={() => {
                if (picked) bind(filmKey(r));
                else {
                  setQuery("");
                  setPicked(r);
                }
              }}
            >
              <span>
                {picked ? label(r) : r.title}
                <small>
                  {picked ? r.director : stamp(r.date)}　
                  {r.poll?.year ?? r.year}
                </small>
              </span>
              {poll && (picked || linked) ? (
                <span>
                  {rankLabel((picked ? r : filmFor(index, r)).poll)}
                  {!picked && " " + label(filmFor(index, r))}
                </span>
              ) : (
                r.memberKey && (
                  <span>
                    套内 · #{pad(r.parentSpine)}
                    {!picked && " " + label(filmFor(index, r))}
                  </span>
                )
              )}
              {!poll && r.spine && (
                <span>
                  #{pad(r.spine)}
                  {!picked && " " + label(index.byNumber.get(r.spine))}
                </span>
              )}
              <ArrowRight />
            </button>
          ))}
          {list.length > limit && (
            <button className="load" onClick={() => setLimit(limit + 50)}>
              继续浏览　{limit} / {list.length}
            </button>
          )}
          {!list.length && <p>没有匹配的条目。</p>}
        </div>
      </>
    );
  return (
    <>
      <div className="eyebrow">
        {archive
          ? "我的收藏"
          : series
            ? "SERIES · 剧集书架"
            : poll
              ? poll.label + " · " + poll.name
              : "CRITERION"}
      </div>
      <h2>{personal ? "我的数据" : "示例数据"}</h2>
      <p>
        {archive && personal
          ? "看过和想看都会保留，包括未入榜的作品。同步只读取豆瓣，确认导入后才会更新本机收藏。"
          : series
            ? "剧集和电影共用同一次豆瓣同步，按豆瓣编号逐季匹配。同步只读取，不写入。本机札记需在对应季单独预览并确认，才会写入豆瓣短评。"
            : personal
              ? bridge
                ? "同步时也会从豆瓣「看过」的短评中恢复初看札记和重看记录。未写入的札记和夹笺只保存在本机。"
                : "个人记录只保存在当前浏览器。"
              : "本页的观看日期和札记是示例。切换到个人片库后，示例不会计入你的覆盖。"}
      </p>
      {personal && !pending && !reading && syncControl}
      {archive && personal && !pending && !reading && (
        <div className="sync-overview">
          <small>
            {data.account || "本地导入"}　·　看过 {data.synced.length} 条 · 想看{" "}
            {wishTotal} 条
          </small>
        </div>
      )}
      {tv && (
        <div className="sync-overview">
          <small>
            {data.account || "个人片库"}　·　各榜去重后已看过 {tv.count} /{" "}
            {shows.length} 部剧
          </small>
          <p>
            匹配豆瓣「看过」{tv.matches} 条，「想看」{tv.wishMatches} 条。
          </p>
        </div>
      )}
      {!archive &&
        !series &&
        personal &&
        !reading &&
        !pending &&
        (data.synced.length > 0 || wishTotal > 0) && (
          <div className="sync-overview">
            <small>
              {data.account || "本地导入"}　·　{data.synced.length} 条「看过」
            </small>
            {data.synced.length > 0 && (
              <>
                <button
                  aria-label={
                    "看过 · 已匹配 " + collection.matched.length + " 条"
                  }
                  onClick={() => setView("matched")}
                >
                  已匹配 {collection.matched.length} 条 <ArrowRight />
                </button>
                <button
                  aria-label={
                    "看过 · 未匹配 " + collection.unmapped.length + " 条"
                  }
                  onClick={() => setView("unmapped")}
                >
                  未匹配 {collection.unmapped.length} 条 <ArrowRight />
                </button>
              </>
            )}
            {!poll && partCount > 0 && (
              <small>
                匹配中含 {partCount} 条套内单片，不单独计入 Spine 覆盖。
              </small>
            )}
            {wishTotal > 0 && (
              <>
                <small>豆瓣「想看」　·　{wishTotal} 条</small>
                <button
                  aria-label={
                    "想看 · 已匹配 " + collection.matchedWishes.length + " 条"
                  }
                  onClick={() => setView("matchedWishes")}
                >
                  已匹配 {collection.matchedWishes.length} 条 <ArrowRight />
                </button>
                <button
                  aria-label={
                    "想看 · 未匹配 " + collection.unmappedWishes.length + " 条"
                  }
                  onClick={() => setView("unmappedWishes")}
                >
                  未匹配 {collection.unmappedWishes.length} 条 <ArrowRight />
                </button>
              </>
            )}
          </div>
        )}
      {pending ? (
        <div className="notice">
          {pending.wishes && <p>豆瓣账号　{account}</p>}
          {archive ? (
            <ImportSummary data={data} pending={pending} index={archiveIndex} />
          ) : (
            <>
              <p>
                「看过」{pending.rows.length} 条，匹配 {pending.matches} 条
                {!poll && pending.parts
                  ? "（含 " + pending.parts + " 条套内单片）"
                  : ""}
                。合并手动记录后覆盖 {pending.count}{" "}
                {series ? "部剧" : poll ? "部上榜电影" : "个 Spine"}。
              </p>
              {pending.wishes && (
                <p>
                  「想看」{pending.wishes.length} 条，匹配 {pending.wishMatches}{" "}
                  条，不计入已看。
                  {wishTotal > 0 &&
                    !pending.wishes.length &&
                    "确认后会清空上次导入的豆瓣想看列表。"}
                </p>
              )}
            </>
          )}
          {pending.undated > 0 && (
            <p>
              有 {pending.undated}{" "}
              条记录未提供观看日期，已保留为「日期未知」，不计入月份筛选。
            </p>
          )}
          {(pending.firstNotes > 0 || pending.rewatches > 0) && (
            <p>
              从豆瓣短评识别到 {pending.firstNotes} 条初看记录、
              {pending.rewatches} 次重看。合并时保留本机编辑。
            </p>
          )}
          {pending.damaged > 0 && (
            <p role="alert">
              {pending.damaged}{" "}
              部影片的札记格式不明确，已跳过这些札记，保留原有记录。
            </p>
          )}
          {(data.synced.length > 0 || wishTotal > 0) && (
            <p>确认将更新上次同步的列表。你的手动记录和札记会保留。</p>
          )}
          <div className="footer">
            <button disabled={confirming} onClick={discard}>
              取消
            </button>
            <button
              className="primary"
              disabled={confirming}
              onClick={async () => {
                try {
                  if (firstSync?.phase === "ready") {
                    setConfirming(true);
                    const controller = new AbortController();
                    verify.current = controller;
                    const current = await bridge.currentUser(controller.signal);
                    if (controller.signal.aborted) return;
                    if (current !== account) {
                      discard();
                      throw Error("豆瓣账号已更换或退出，请重新同步。");
                    }
                  }
                  const next = pending.wishes
                    ? withDoubanLists(
                        data,
                        pending.rows,
                        pending.wishes,
                        account,
                        archiveIndex,
                      )
                    : {
                        ...data,
                        synced: pending.rows,
                        account: account || "",
                        syncedAt: Date.now(),
                      };
                  if (commit(next, data) === false) return;
                  discard();
                  setStatus("已更新个人片库。");
                } catch (e) {
                  if (e.name !== "AbortError") setError(e.message);
                } finally {
                  setConfirming(false);
                }
              }}
            >
              <Check />
              {confirming ? "正在核对账号…" : "确认导入"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {firstSync?.phase === "error" ? (
            <div className="sync-box">
              <p role="alert">{firstSync.error}</p>
              <button className="outline" onClick={firstSync.dismiss}>
                重新确认账号
              </button>
            </div>
          ) : checking ? (
            <p role="status">正在确认豆瓣账号…</p>
          ) : bridge ? (
            <div className="sync-box">
              {account ? (
                <p>当前豆瓣账号　{account}</p>
              ) : (
                !error && <p>请先登录豆瓣电影，再回来确认账号。</p>
              )}
              {disconnected ? (
                <Reconnect />
              ) : data.account && account && data.account !== account ? (
                <p>本片库已绑定其他账号，请切回原账号同步。</p>
              ) : reading ? (
                <button
                  className="outline"
                  onClick={() =>
                    firstSync?.phase === "reading"
                      ? firstSync.dismiss()
                      : source.current?.abort()
                  }
                >
                  停止同步
                </button>
              ) : account ? (
                <button className="outline" onClick={sync}>
                  <ArrowsClockwise />
                  同步「看过」和「想看」
                </button>
              ) : (
                !error && (
                  <a
                    className="underline"
                    href="https://movie.douban.com/"
                    {...external}
                  >
                    去豆瓣登录 <ArrowRight />
                  </a>
                )
              )}
              {!disconnected &&
                !reading &&
                (!account || (data.account && data.account !== account)) && (
                  <button
                    className="outline"
                    onClick={() => {
                      firstSync?.dismiss();
                      setError("");
                      setAccount("");
                      setChecking(true);
                      setCheckAttempt((n) => n + 1);
                    }}
                  >
                    <ArrowsClockwise /> 重新确认账号
                  </button>
                )}
            </div>
          ) : (
            <div className="sync-box">
              <p>
                本地预览不读取豆瓣账号。安装扩展或油猴脚本后可直接同步，也可以导入自己的
                JSON。
              </p>
              <input
                type="file"
                ref={file}
                hidden
                accept=".json,application/json"
                onChange={loadFile}
              />
              <button className="outline" onClick={() => file.current.click()}>
                <FileArrowUp />
                导入观影记录
              </button>
              <details>
                <summary>查看文件格式</summary>
                <code>
                  {JSON.stringify(
                    [
                      {
                        id: "1291557",
                        title: "花样年华",
                        year: 2000,
                        date: "2026-06-28",
                      },
                    ],
                    null,
                    2,
                  )}
                </code>
              </details>
            </div>
          )}
          {!bridge && (
            <button
              className="underline"
              onClick={() => switchProfile(personal ? "demo" : "personal")}
            >
              {personal ? "返回示例数据" : "切换到个人片库"} <ArrowRight />
            </button>
          )}
        </>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {archive ? (
        <p className="fineprint">
          按豆瓣条目计数，分季分别保留。分类和个人星数来自豆瓣列表；你的分类更正、追剧进度和未写入豆瓣的札记只留在本机。
        </p>
      ) : series ? (
        <p className="fineprint">
          榜单与奖项为收录快照，按已收录的季统计，不含特别篇。问号表示还没有对应豆瓣编号，可在该季旁关联条目或本机补记。
        </p>
      ) : (
        <>
          <details className="rating-sources">
            <summary>评分与分类来源</summary>
            <p>
              类型与制片地区参考 TMDB 和 Criterion。
              {snapshots.imdb || snapshots.douban
                ? "评分为公开均分，不是你的个人打分。缺分不计零分，套装不合并计分。"
                : "本版本未附带评分快照，不影响豆瓣同步和观影记录。"}
            </p>
            {snapshots.imdb && (
              <>
                <p>IMDb 快照 {stamp(snapshots.imdb)}</p>
                <p lang="en">
                  Information courtesy of IMDb (https://www.imdb.com). Used with
                  permission.
                </p>
              </>
            )}
            {snapshots.douban && (
              <p>
                <a
                  href={snapshots.doubanSource}
                  className="underline"
                  {...external}
                >
                  豆瓣评分快照
                </a>{" "}
                收录于 {stamp(snapshots.douban)}，单片更新日期见详情。
              </p>
            )}
          </details>
          {poll ? (
            <p className="fineprint">
              榜单按 {poll.brand} 官方名次排列，
              {poll.rows.some((row) => row.tied) && "含并列"}共{" "}
              {catalog.length.toLocaleString("en-US")}{" "}
              部。同步的「看过」和「想看」在所有片单中共用。{" "}
              <a href={poll.url} className="underline" {...external}>
                {poll.brand} 原榜 ↗
              </a>
            </p>
          ) : (
            <p className="fineprint">
              目录更新于 2026.12.26 · 收录至 #{pad(catalog.at(-1).spine)}
              ，含套装与预告。
              <br />
              目录随帧藏版本更新，豆瓣同步更新「看过」和「想看」。{" "}
              <a
                href="https://www.criterion.com/shop/collection/754-coming-soon/list"
                className="underline"
                {...external}
              >
                查看 CC 发行预告 ↗
              </a>
            </p>
          )}
        </>
      )}
    </>
  );
}
