import { useText } from "./Language.jsx";
import { useMemo, useState } from "react";
import { ArrowUpRight, Check, MagnifyingGlass } from "@phosphor-icons/react";
import { Panel } from "./Diary.jsx";
import { external } from "./Film.jsx";
import {
  bindSeason,
  matchCandidates,
  seasonName,
  subjectLink,
  seasonRecord,
} from "./series.js";

export function SeasonMatch({ show, record, original, save, close, cloud }) {
  const tr = useText();
  const place = cloud ? "帧藏" : "本机";
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState("");
  const { n, id, custom } = record;
  const byNumber = /^(?:https?:|\d+$)/i.test(query.trim());
  const year = n === 1 ? show.year : show.volumes?.[n]?.[0];
  const title = show.cn + " · " + tr(seasonName(show, n));
  const candidates = useMemo(
    () => matchCandidates(original, show, n, query),
    [original, show, n, query],
  );
  const current = [
    ...(original.synced ?? []),
    ...(original.syncedWishes ?? []),
  ].find((r) => String(r.id) === String(id));
  function submit(e) {
    e.preventDefault();
    if (!query.trim()) return;
    if (byNumber) return preview(query);
    if (candidates.length === 1 && Number(candidates[0].id) !== id)
      return preview(candidates[0].id);
    if (candidates.length > 1) setError("有多个相似条目，请在下方选择这一季。");
  }
  function preview(value) {
    setError("");
    try {
      const next = bindSeason(original, show, n, value);
      const nextId = seasonRecord(next, show, n).id;
      const item = [
        ...(original.synced ?? []),
        ...(original.syncedWishes ?? []),
      ].find((r) => String(r.id) === String(nextId));
      setSelection({ next, nextId, item, reset: value === undefined });
    } catch (e) {
      setError(e.message);
    }
  }
  const subject = (number, name) => (
    <a className="tv-subject" href={subjectLink(show, n, number)} {...external}>
      {name ? name + " · " : ""}#{number} <ArrowUpRight size={15} />
    </a>
  );
  return (
    <Panel title={tr("核对豆瓣关联 · ") + title} close={close}>
      <div className="tv-form tv-match">
        <div className="eyebrow">{tr("SERIES / 核对豆瓣关联")}</div>
        <h2>{title}</h2>
        <p>
          {tr("当前：")}
          {id ? subject(id, current?.title) : tr("未关联")}
          {custom && " · " + tr(place) + tr("调整")}
        </p>
        {selection ? (
          <>
            <div className="tv-proof">
              <b>
                {selection.reset
                  ? tr("恢复目录默认关联")
                  : selection.nextId
                    ? tr("确认是这一季？")
                    : tr("仅在{0}解除关联？", tr(place))}
              </b>
              {selection.nextId ? (
                subject(selection.nextId, selection.item?.title)
              ) : (
                <span>{tr("此季将不再匹配豆瓣记录。")}</span>
              )}
              {!!selection.nextId && (
                <small>
                  {selection.item
                    ? tr("会重新匹配{0}已有的豆瓣记录。", tr(place))
                    : tr("当前同步列表中没有此条目，关联不会自动标为看过。")}
                </small>
              )}
              {year > 0 &&
                selection.item?.year > 0 &&
                Number(selection.item.year) !== year && (
                  <small role="alert">
                    {tr("条目年份")} {selection.item.year} {tr("与本季首播年")}{" "}
                    {year} {tr("不同，请核对版本。")}
                  </small>
                )}
            </div>
            <p>
              {tr("只调整帧藏的匹配，不修改豆瓣。原来的")}
              {tr(place)}
              {tr("札记仍保留在这一季。")}
            </p>
            <div className="footer">
              <button
                onClick={() => {
                  setSelection(null);
                  setError("");
                }}
              >
                {tr("返回核对")}
              </button>
              <button
                className="primary"
                onClick={() =>
                  save(selection.next, original)
                    ? close()
                    : setError("保存失败，请关闭后重新核对片库。")
                }
              >
                <Check />{" "}
                {selection.reset
                  ? tr("恢复默认")
                  : selection.nextId
                    ? tr("确认关联")
                    : tr("确认解除")}
              </button>
            </div>
          </>
        ) : (
          <>
            <form onSubmit={submit}>
              <label>
                {tr("搜索我的记录，或粘贴豆瓣条目链接 / 编号")}
                <input
                  autoFocus
                  type="search"
                  value={query}
                  maxLength={500}
                  placeholder={show.cn}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setError("");
                  }}
                />
              </label>
              <div className="tv-hints">
                <a href={subjectLink(show, n, 0)} {...external}>
                  <MagnifyingGlass size={15} /> {tr("在豆瓣查找")}
                </a>
                {byNumber && <button type="submit">{tr("核对编号 →")}</button>}
              </div>
            </form>
            <div className="tv-candidates">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  disabled={Number(c.id) === id || !!c.otherSeason}
                  onClick={() => preview(c.id)}
                >
                  <strong>{c.title}</strong>
                  <small>
                    {[c.year, "#" + c.id].filter(Boolean).join(" · ")}
                  </small>
                  <span>
                    {c.otherSeason
                      ? tr("属于 ") + tr(seasonName(show, c.otherSeason))
                      : Number(c.id) === id
                        ? tr("当前")
                        : c.wish
                          ? tr("想看")
                          : tr("看过")}
                  </span>
                </button>
              ))}
              {!candidates.length && (
                <p>
                  {tr("没有可选的同步记录。可以去豆瓣找到对应季，再粘贴链接。")}
                </p>
              )}
            </div>
            <div className="footer">
              {id > 0 && (
                <button className="delete" onClick={() => preview(null)}>
                  {tr("解除关联")}
                </button>
              )}
              {custom && (
                <button onClick={() => preview(undefined)}>
                  {tr("恢复默认")}
                </button>
              )}
              <button onClick={close}>{tr("取消")}</button>
            </div>
          </>
        )}
        {error && <p role="alert">{tr(error)}</p>}
      </div>
    </Panel>
  );
}
