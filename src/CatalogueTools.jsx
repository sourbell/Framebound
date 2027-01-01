import { useText } from "./Language.jsx";
import { useId, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CaretDown,
  Check,
  Intersect,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { initialFacets, isRating, snapshots, sorts } from "./catalogue.js";
import { stamp } from "./collection.js";
import {
  allIntersection,
  IntersectionPanel,
  otherListCount,
  sourceName,
} from "./Intersection.jsx";

const labels = {
  decade: "上映年代",
  country: "国家 / 地区",
  genre: "电影类型",
  month: "观看月份",
};
const display = (key, value) =>
  key === "exclusive"
    ? "仅本榜收录"
    : key === "month"
      ? stamp(value) + " 看过"
      : key === "unfold"
        ? "展开套装"
        : value;

function Picker({ title, value, children, onChange, caption }) {
  const tr = useText();
  return (
    <label className="catalog-select">
      <span>{tr(caption)}</span>
      <CaretDown size={16} />
      <select
        aria-label={tr(title)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function SortControl({ sort, desc, reorder, poll }) {
  const tr = useText();
  const primary = poll ? "rank" : "spine";
  const direction = desc ? "降序" : "升序";
  return (
    <div className="sort-choice">
      <Picker
        title={tr("排序方式")}
        caption={tr(sorts[sort])}
        value={sort}
        onChange={(next) => reorder(next, next !== primary)}
      >
        {Object.entries(sorts)
          .filter(([key]) => key !== (poll ? "spine" : "rank"))
          .map(([key, title]) => (
            <option key={key} value={key}>
              {tr(title)}
            </option>
          ))}
      </Picker>
      <button
        onClick={() => reorder(sort, !desc)}
        aria-label={tr(
          "{0}当前{1}，切换为{2}",
          tr(sorts[sort]),
          tr(direction),
          desc ? tr("升序") : tr("降序"),
        )}
        title={tr(direction) + tr("，点击反转")}
      >
        {desc ? <ArrowDown size={19} /> : <ArrowUp size={19} />}
      </button>
    </div>
  );
}

export function CatalogueTools({
  heading,
  layout,
  state,
  watchState,
  facets,
  update,
  sort,
  desc,
  reorder,
  options,
  months,
  count,
  rated,
  poll,
  top,
  setTop,
  intersection,
  intersect,
  matches,
  searching,
  clearFilters,
}) {
  const tr = useText();
  const [shown, setShown] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const compare = useRef(null);
  const panelId = useId();
  const comparing = intersection.length > 0;
  const cc = intersection.includes("criterion");
  const toggleList = (id) =>
    intersect(
      intersection.includes(id)
        ? intersection.filter((item) => item !== id)
        : [...intersection, id],
    );
  function collapse() {
    setExpanded(false);
    compare.current?.focus({ preventScroll: true });
  }
  const toggle = useRef(null);
  const scopes = useRef(null);
  const id = useId();
  const primary = poll ? "rank" : "spine";
  const ratingSort = isRating(sort);
  const change = (key, value) => update({ ...facets, [key]: value });
  const filters = [
    ...(state !== "全部" ? [[state, () => watchState("全部")]] : []),
    ...(top ? [["Top " + top, () => setTop(0)]] : []),
    ...Object.entries(facets)
      .filter(([key, value]) => value && !(key === "unfold" && comparing))
      .map(([key, value]) => [
        display(key, value),
        () => change(key, initialFacets[key]),
      ]),
  ];
  const active = [...filters];
  if (!expanded && comparing)
    active.unshift([
      intersection.length === otherListCount
        ? allIntersection
        : intersection.map(sourceName).join(" ∩ "),
      () => intersect([]),
    ]);
  const sorted = sort !== primary || desc;
  const result =
    count.toLocaleString("en-US") + (state === "套装" ? " 套" : " 部");
  return (
    <div className="catalog-tools">
      <div className="indexbar">
        {heading}
        {(!!active.length || sorted) && (
          <div className="catalog-summary">
            <span role="status" aria-atomic="true">
              {tr(result)}
            </span>
            {active.map(([title, remove]) => (
              <button
                className="facet-remove"
                key={title}
                aria-label={tr("移除") + tr(title)}
                onClick={remove}
              >
                {tr(title)}
                <X size={13} />
              </button>
            ))}
            {sorted && (
              <button
                className="facet-remove"
                aria-label={tr(
                  "{0}{1}，恢复默认排序",
                  tr(sorts[sort]),
                  desc ? tr("降序") : tr("升序"),
                )}
                title={tr("恢复默认排序")}
                onClick={() => reorder(primary, false)}
              >
                {tr(sorts[sort])}{" "}
                {desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                <X size={13} />
              </button>
            )}
            {!!active.length && (
              <button className="clear-facets" onClick={clearFilters}>
                {tr("清除筛选")}
              </button>
            )}
          </div>
        )}

        <div className="catalog-actions">
          <button
            ref={compare}
            className="intersection-trigger"
            aria-label={tr("片单交集")}
            aria-controls={panelId}
            aria-expanded={expanded}
            data-active={comparing || undefined}
            title={tr("查看多份片单共同收录的电影")}
            onClick={() => {
              if (!expanded) {
                const parent = compare.current.closest(".catalog-anchor");
                if (
                  parent.getBoundingClientRect().top >
                  document.querySelector("header").offsetHeight + 4
                )
                  parent.scrollIntoView({
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "instant"
                      : "smooth",
                  });
              }
              setExpanded(!expanded);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && expanded) collapse();
            }}
          >
            <Intersect size={19} weight="duotone" aria-hidden="true" />
            <span>{tr("片单交集")}</span>
            <CaretDown size={14} aria-hidden="true" />
          </button>
          <button
            ref={toggle}
            className="filter-trigger"
            aria-label={
              filters.length
                ? tr("筛选与排序，已选 {0} 项", filters.length)
                : tr("筛选与排序")
            }
            popoverTarget={id}
            aria-controls={id}
            aria-expanded={shown}
          >
            <SlidersHorizontal size={18} />
            <span>
              {tr("筛选")}
              <span className="sort-label">{tr("与排序")}</span>
            </span>
            {!!filters.length && <b>{filters.length}</b>}
            <CaretDown size={14} />
          </button>
          {layout}
        </div>
      </div>
      {expanded && (
        <IntersectionPanel
          id={panelId}
          poll={poll}
          selection={intersection}
          toggle={toggleList}
          change={intersect}
          matches={matches}
          filtered={
            !!(
              searching ||
              top ||
              facets.decade ||
              facets.country ||
              facets.genre ||
              facets.month
            )
          }
          month={facets.month}
          state={state}
          watchState={watchState}
          collapse={collapse}
        />
      )}
      <div
        className="filter-panel"
        id={id}
        popover="auto"
        role="group"
        aria-label={tr("筛选与排序")}
        onToggle={(e) => {
          const open = e.newState === "open";
          setShown(open);
          if (open)
            scopes.current
              .querySelector('[aria-pressed="true"]')
              .focus({ preventScroll: true });
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            e.relatedTarget !== toggle.current &&
            !e.currentTarget.contains(e.relatedTarget)
          )
            e.currentTarget.hidePopover();
        }}
      >
        <div className="filter-head">
          <strong>{tr("筛选与排序")}</strong>
          <button
            aria-label={tr("收起筛选")}
            popoverTarget={id}
            popoverTargetAction="hide"
          >
            <X size={19} />
          </button>
        </div>
        <div
          ref={scopes}
          className="filter-scopes"
          role="group"
          aria-label={tr("观看状态")}
        >
          {[
            "全部",
            "已看",
            "未看",
            "想看",
            ...(!poll && !comparing ? ["套装"] : []),
          ].map((name) => (
            <button
              key={name}
              aria-pressed={state === name}
              onClick={() => watchState(name)}
            >
              {tr(name)}
            </button>
          ))}
        </div>
        {poll && (
          <div className="poll-quick">
            <button
              className="poll-toggle"
              aria-pressed={!!top}
              onClick={() => setTop(top ? 0 : poll.top)}
            >
              Top {poll.top}
            </button>
            <button
              className="poll-toggle"
              aria-pressed={cc}
              onClick={() => toggleList("criterion")}
            >
              {tr("CC 收录")}
            </button>
            {poll.exclusive && (
              <button
                className="poll-toggle"
                aria-pressed={!!facets.exclusive}
                title={tr("只看未被其他电影片单收录的作品")}
                onClick={() => change("exclusive", !facets.exclusive)}
              >
                {tr("仅本榜收录")}
              </button>
            )}
            {poll.note && <span className="poll-ties">{tr(poll.note)}</span>}
          </div>
        )}
        <div className="filter-fields">
          {Object.entries(labels).map(([key, title]) => {
            const values = key === "month" ? months : options[key];
            return (
              <div key={key} className="facet-field">
                <span>{tr(title)}</span>
                <Picker
                  title={tr(title)}
                  value={facets[key]}
                  caption={
                    facets[key]
                      ? display(key, facets[key])
                      : key === "month" && !months.length
                        ? tr("暂无记录")
                        : tr("不限")
                  }
                  onChange={(value) => change(key, value)}
                >
                  <option value="">{tr("不限")}</option>
                  {values.map((value) => (
                    <option key={value} value={value}>
                      {key === "month" ? tr(stamp(value)) : tr(value)}
                    </option>
                  ))}
                </Picker>
              </div>
            );
          })}
        </div>
        <div className="filter-order">
          <span>{tr("排序")}</span>
          <SortControl sort={sort} desc={desc} reorder={reorder} poll={poll} />
        </div>
        {!poll && !comparing && (
          <button
            className="unfold"
            aria-pressed={facets.unfold}
            onClick={() => change("unfold", !facets.unfold)}
            title={tr("按单片查看，同一部只列一次")}
          >
            <span>{facets.unfold && <Check size={14} weight="bold" />}</span>
            {tr("展开套装")}
          </button>
        )}
        {ratingSort && state === "套装" && (
          <button
            className="clear-facets"
            onClick={() => change("unfold", true)}
          >
            {tr("套装无总分，按单片查看")}
          </button>
        )}
        {ratingSort && state !== "套装" && (
          <p className="rating-caption">
            {rated} {tr("部有评分 ·")} {sort === "imdb" ? "IMDb" : tr("豆瓣")}
            {tr("快照")} {stamp(snapshots[sort])} {tr("· 缺分置后")}
            {sort === "douban" && tr(" · 单片日期见详情")}
          </p>
        )}
        <div className="filter-foot">
          <button
            disabled={!active.length && !sorted && !comparing}
            onClick={(e) => {
              scopes.current.firstElementChild.focus({ preventScroll: true });
              clearFilters();
              reorder(primary, false);
            }}
          >
            {tr("重置")}
          </button>
          <button popoverTarget={id} popoverTargetAction="hide">
            <span aria-live="polite" aria-atomic="true">
              {tr("查看")} {tr(result)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
