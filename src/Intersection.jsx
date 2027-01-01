import { useText } from "./Language.jsx";
import { Check, Plus, X } from "@phosphor-icons/react";
import { pad, rankLabel } from "./collection.js";
import { polls } from "./polls.js";
import "./intersection.css";

const sources = ["criterion", ...Object.keys(polls)];
export const allIntersection = sources.length === 5 ? "五榜交集" : "四榜交集";
export const otherListCount = sources.length - 1;
export const sourceName = (id) =>
  id === "criterion"
    ? "CC"
    : polls[id].brand === "BFI"
      ? "BFI " + polls[id].name
      : polls[id].brand;

const sourceId = (poll) =>
  poll ? sources.find((id) => polls[id] === poll) : "criterion";

export function IntersectionPanel({
  id,
  poll,
  selection,
  toggle,
  change,
  matches,
  filtered,
  month,
  state,
  watchState,
  collapse,
}) {
  const tr = useText();
  const base = sourceId(poll);
  const others = sources.filter((key) => key !== base);
  const seen = matches.filter((row) => row.entry).length;
  const counts = {
    全部: matches.length,
    已看: seen,
    未看: matches.length - seen,
    想看: matches.filter((row) => row.wished).length,
  };
  return (
    <section
      className="intersection-panel"
      id={id}
      aria-label={tr("片单交集")}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          collapse();
        }
      }}
    >
      <div
        className="intersection-sources"
        role="group"
        aria-label={tr("勾选要同时收录的片单")}
      >
        <span className="intersection-base" title={tr("当前片单")}>
          {tr(sourceName(base))} <span aria-hidden="true">∩</span>
        </span>
        <div className="intersection-options">
          {others.map((key) => {
            const active = selection.includes(key);
            const Icon = active ? Check : Plus;
            return (
              <button
                key={key}
                data-source={key}
                aria-pressed={active}
                onClick={() => toggle(key)}
              >
                <Icon size={15} weight="bold" aria-hidden="true" />
                {tr(sourceName(key))}
              </button>
            );
          })}
        </div>
        <button
          className="intersection-all"
          onClick={() => change(others)}
          disabled={selection.length === others.length}
        >
          {tr(allIntersection)}
        </button>
        <button
          className="intersection-reset"
          disabled={!selection.length}
          onClick={() => change([])}
        >
          {tr("重置交集")}
        </button>
        <button
          className="intersection-collapse"
          aria-label={tr("收起片单交集")}
          onClick={collapse}
        >
          <X size={18} />
        </button>
      </div>
      {selection.length ? (
        <div className="intersection-results">
          <span className="intersection-count" role="status" aria-atomic="true">
            {filtered ? tr("符合条件") : tr("共同收录")}{" "}
            <strong>{matches.length}</strong> {tr("部")}
          </span>
          <div role="group" aria-label={tr("交集观看状态")}>
            {Object.entries(counts).map(([name, count]) => (
              <button
                key={name}
                data-state={name}
                aria-pressed={state === name}
                title={
                  month && (name === "未看" || name === "想看")
                    ? tr("切换后将清除观看月份")
                    : undefined
                }
                onClick={() => watchState(name)}
              >
                {tr(name)} {name !== "全部" && !month && <b>{count}</b>}
              </button>
            ))}
          </div>
          {(!poll || selection.includes("criterion")) && (
            <span className="intersection-note">{tr("含套内单片")}</span>
          )}
        </div>
      ) : (
        <p>{tr("选择一份或多份片单，找出它们和当前片单共同收录的电影。")}</p>
      )}
    </section>
  );
}

// The main row already displays the current list's rank or Spine.
export function CrossRanks({ film, locations, poll, showAll = false }) {
  const tr = useText();
  const current = showAll ? null : sourceId(poll);
  return (
    <small className="cross-ranks">
      {locations.map(({ source, row, target }) => {
        if (source === current) return null;
        if (!row)
          return (
            <span key={source}>
              CC {film.parentSpine && tr("套内 ")}
              <b>#{pad(target)}</b>
            </span>
          );
        const other = polls[source];
        return (
          <span
            key={source}
            title={tr(sourceName(source)) + " · " + tr(rankLabel(row))}
          >
            {other.brand === "BFI"
              ? tr(other.name.slice(0, -1))
              : tr(other.brand)}{" "}
            <b>#{row.rank}</b>
          </span>
        );
      })}
    </small>
  );
}
