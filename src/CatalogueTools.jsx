import { useId, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CaretDown,
  Check,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { initialFacets, isRating, snapshots, sorts } from "./catalogue.js";
import { stamp } from "./collection.js";

const labels = {
  decade: "上映年代",
  country: "国家 / 地区",
  genre: "电影类型",
  month: "观看月份",
};
const display = (key, value) =>
  key === "month"
    ? stamp(value) + " 看过"
    : key === "unfold"
      ? "展开套装"
      : value;

function Picker({ title, value, children, onChange, caption }) {
  return (
    <label className="catalog-select">
      <span>{caption}</span>
      <CaretDown size={16} />
      <select
        aria-label={title}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function SortControl({ sort, desc, reorder, poll }) {
  const primary = poll ? "rank" : "spine";
  const direction = desc ? "降序" : "升序";
  return (
    <div className="sort-choice">
      <Picker
        title="排序方式"
        caption={sorts[sort]}
        value={sort}
        onChange={(next) => reorder(next, next !== primary)}
      >
        {Object.entries(sorts)
          .filter(([key]) => key !== (poll ? "spine" : "rank"))
          .map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
      </Picker>
      <button
        onClick={() => reorder(sort, !desc)}
        aria-label={
          sorts[sort] +
          "当前" +
          direction +
          "，切换为" +
          (desc ? "升序" : "降序")
        }
        title={direction + "，点击反转"}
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
  cc,
  setCc,
  clearFilters,
}) {
  const [shown, setShown] = useState(false);
  const toggle = useRef(null);
  const scopes = useRef(null);
  const id = useId();
  const primary = poll ? "rank" : "spine";
  const ratingSort = isRating(sort);
  const change = (key, value) => update({ ...facets, [key]: value });
  const active = [
    ...(state !== "全部" ? [[state, () => watchState("全部")]] : []),
    ...(top ? [["Top " + top, () => setTop(0)]] : []),
    ...(cc ? [["CC 收录", () => setCc(false)]] : []),
    ...Object.entries(facets)
      .filter(([, value]) => value)
      .map(([key, value]) => [
        display(key, value),
        () => change(key, initialFacets[key]),
      ]),
  ];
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
              {result}
            </span>
            {active.map(([title, remove]) => (
              <button
                className="facet-remove"
                key={title}
                aria-label={"移除" + title}
                onClick={remove}
              >
                {title}
                <X size={13} />
              </button>
            ))}
            {sorted && (
              <button
                className="facet-remove"
                aria-label={
                  sorts[sort] + (desc ? "降序" : "升序") + "，恢复默认排序"
                }
                title="恢复默认排序"
                onClick={() => reorder(primary, false)}
              >
                {sorts[sort]}{" "}
                {desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                <X size={13} />
              </button>
            )}
            {!!active.length && (
              <button className="clear-facets" onClick={clearFilters}>
                清除筛选
              </button>
            )}
          </div>
        )}

        <div className="catalog-actions">
          <button
            ref={toggle}
            className="filter-trigger"
            aria-label={
              active.length
                ? "筛选与排序，已选 " + active.length + " 项"
                : "筛选与排序"
            }
            popoverTarget={id}
            aria-controls={id}
            aria-expanded={shown}
          >
            <SlidersHorizontal size={18} />
            <span>
              筛选<span className="sort-label">与排序</span>
            </span>
            {!!active.length && <b>{active.length}</b>}
            <CaretDown size={14} />
          </button>
          {layout}
        </div>
      </div>
      <div
        className="filter-panel"
        id={id}
        popover="auto"
        role="group"
        aria-label="筛选与排序"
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
          <strong>筛选与排序</strong>
          <button
            aria-label="收起筛选"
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
          aria-label="观看状态"
        >
          {["全部", "已看", "未看", "想看", ...(!poll ? ["套装"] : [])].map(
            (name) => (
              <button
                key={name}
                aria-pressed={state === name}
                onClick={() => watchState(name)}
              >
                {name}
              </button>
            ),
          )}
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
              onClick={() => setCc(!cc)}
            >
              CC 收录
            </button>
            {poll.note && <span className="poll-ties">{poll.note}</span>}
          </div>
        )}
        <div className="filter-fields">
          {Object.entries(labels).map(([key, title]) => {
            const values = key === "month" ? months : options[key];
            return (
              <div key={key} className="facet-field">
                <span>{title}</span>
                <Picker
                  title={title}
                  value={facets[key]}
                  caption={
                    facets[key]
                      ? display(key, facets[key])
                      : key === "month" && !months.length
                        ? "暂无记录"
                        : "不限"
                  }
                  onChange={(value) => change(key, value)}
                >
                  <option value="">不限</option>
                  {values.map((value) => (
                    <option key={value} value={value}>
                      {key === "month" ? stamp(value) : value}
                    </option>
                  ))}
                </Picker>
              </div>
            );
          })}
        </div>
        <div className="filter-order">
          <span>排序</span>
          <SortControl sort={sort} desc={desc} reorder={reorder} poll={poll} />
        </div>
        {!poll && (
          <button
            className="unfold"
            aria-pressed={facets.unfold}
            onClick={() => change("unfold", !facets.unfold)}
            title="按单片查看，同一部只列一次"
          >
            <span>{facets.unfold && <Check size={14} weight="bold" />}</span>
            展开套装
          </button>
        )}
        {ratingSort && state === "套装" && (
          <button
            className="clear-facets"
            onClick={() => change("unfold", true)}
          >
            套装无总分，按单片查看
          </button>
        )}
        {ratingSort && state !== "套装" && (
          <p className="rating-caption">
            {rated} 部有评分 · {sort === "imdb" ? "IMDb" : "豆瓣"}快照{" "}
            {stamp(snapshots[sort])} · 缺分置后
            {sort === "douban" && " · 单片日期见详情"}
          </p>
        )}
        <div className="filter-foot">
          <button
            disabled={!active.length && !sorted}
            onClick={(e) => {
              scopes.current.firstElementChild.focus({ preventScroll: true });
              clearFilters();
              reorder(primary, false);
            }}
          >
            重置
          </button>
          <button popoverTarget={id} popoverTargetAction="hide">
            <span aria-live="polite" aria-atomic="true">
              查看 {result}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
