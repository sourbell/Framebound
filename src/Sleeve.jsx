import { useText } from "./Language.jsx";
import { memo, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowsClockwise,
  BookmarkSimple,
  X,
} from "@phosphor-icons/react";
import {
  label,
  pad,
  rankNumber,
  rankLabel,
  stamp,
  memberViewing,
} from "./collection.js";
import { coverArt } from "./catalogue.js";
import { CrossRanks } from "./Intersection.jsx";
import { filmLocations } from "./polls.js";
import { edition } from "./editions.js";

// Vector printing stays sharp at both shelf and inspection sizes. The case
// itself is decorative: the parent button owns the accessible film label.
export const Sleeve = memo(function Sleeve({ film }) {
  const { color, ink } = edition(film);
  const number = film.poll ? rankNumber(film.poll) : String(film.spine);
  const title = film.title.toUpperCase();
  const long = title.length > 24;
  const print = long ? title.slice(0, 23).trimEnd() + "…" : title;
  return (
    <span
      className="edge"
      aria-hidden="true"
      style={{ "--paper-tone": color, "--print": ink }}
    >
      <svg viewBox="0 0 24 208" preserveAspectRatio="none" focusable="false">
        <rect
          x="1.8"
          y="6"
          width="20.4"
          height="16"
          rx="1.8"
          fill="currentColor"
        />
        <text
          x="12"
          y="17.8"
          className="case-no"
          fontSize={number.length > 3 ? 8 : number.length > 2 ? 10 : 12}
          textLength={number.length > 2 ? 18 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {number}
        </text>
        <text
          className="case-name"
          transform="translate(7.7 104) rotate(90)"
          textLength={print.length > 15 ? 142 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {print}
        </text>
        <g fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="192" r="6.4" />
          <path d="M12 188v8m-3.6-5.6v3.2m7.2-3.2v3.2" />
        </g>
      </svg>
    </span>
  );
});

function CaseBack({ film, entries, collection, rewatchSlip, wished, flipped }) {
  const tr = useText();
  const first = entries.findLast((e) => e.date || e.undatedFirst);
  const note = entries.find((e) => e.note?.trim());
  const locations = filmLocations(film).filter((r) => r.target != null);
  const viewed = film.program?.filter((part) =>
    memberViewing(part, collection),
  ).length;
  const count = entries.length;
  return (
    <span className="case-back" id="sleeve-record" aria-hidden={!flipped}>
      <span className="case-imprint">
        <i lang="en">Framebound</i>
        <span>{film.poll?.yearLabel ?? film.poll?.year ?? film.year}</span>
      </span>
      <strong className="case-title" title={label(film)}>
        {label(film)}
      </strong>
      <span className="case-ledger">
        {count ? (
          <>
            <span>
              {film.program ? tr("整套初看") : tr("初看")}{" "}
              <time>{tr(stamp(first?.date))}</time>
            </span>
            <span>
              <b>{count}</b> {tr("次")}
            </span>
          </>
        ) : film.program ? (
          <span>
            {tr("套内已看")} {viewed} / {film.program.length} {tr("部")}
          </span>
        ) : (
          <span>{wished ? tr("已加入想看") : tr("未看")}</span>
        )}
      </span>
      <span className="case-excerpts">
        {note ? (
          <span className="case-note">
            <small>
              {tr("最近札记")}
              {note.date && count > 1 && " · " + stamp(note.date)}
            </small>
            <span title={note.note}>{note.note}</span>
          </span>
        ) : (
          !rewatchSlip && (
            <span className="case-note">
              <small>{film.program ? tr("套装") : tr("导演")}</small>
              <span>
                {film.program
                  ? count
                    ? tr("套内单片已看 ") +
                      viewed +
                      " / " +
                      film.program.length +
                      tr(" 部")
                    : tr("暂无整套观看记录")
                  : film.director}
              </span>
            </span>
          )
        )}
        {rewatchSlip && (
          <span className="case-note case-slip">
            <small>
              <BookmarkSimple weight="fill" size={12} />
              {tr("重看夹笺")}
            </small>
            <span title={rewatchSlip}>{rewatchSlip}</span>
          </span>
        )}
      </span>
      <CrossRanks film={film} locations={locations} showAll />
    </span>
  );
}

// Animate relative to the real slot, including a scrolled, partial last shelf.
// The front art never has to finish loading for the pull to work.
export function PulledCase({
  film,
  slot,
  dismiss,
  returnMotion,
  open,
  entries,
  collection,
  rewatchSlip,
  wished,
}) {
  const tr = useText();
  const target = useRef(null);
  const moving = useRef(null);
  const [flipped, setFlipped] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { color, ink, cover, local, kind = "发行封面" } = coverArt(film, true);
  const [src, setSrc] = useState(cover ?? local);
  const flip = () => {
    if (!target.current?.classList.contains("returning"))
      setFlipped((value) => !value);
  };
  useLayoutEffect(() => {
    const turn = (event) => {
      if (
        event.key?.toLowerCase() !== "f" ||
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        !(slot === event.target || target.current.contains(event.target))
      )
        return;
      event.preventDefault();
      flip();
    };
    document.addEventListener("keydown", turn);
    return () => document.removeEventListener("keydown", turn);
  }, [slot]);
  useLayoutEffect(() => {
    const box = target.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const flight = (turn = 0) => {
      const here = box.getBoundingClientRect();
      const start = slot.getBoundingClientRect();
      const x = start.x + start.width / 2 - here.x - here.width / 2;
      const y = start.y + start.height / 2 - here.y - here.height / 2;
      const scale = start.height / here.height;
      // Keep the vanishing point on the travelling case, not on its destination.
      const pose = (dx, dy, size, yaw, tilt, depth) =>
        `translate(${dx}px,${dy}px) scale(${size}) perspective(1450px) translateZ(${depth}px) rotateY(${yaw}deg) rotateZ(${tilt}deg)`;
      const spineDepth = -here.width / 2;
      return [
        { transform: pose(x, y, scale, 90, 0, spineDepth), offset: 0 },
        {
          transform: pose(x, y - 46, scale * 1.08, 90, 0, spineDepth),
          offset: 0.23,
        },
        {
          transform: pose(
            x * 0.53,
            y * 0.32,
            0.81,
            57 + turn * 64,
            -3,
            spineDepth * 0.65,
          ),
          offset: 0.57,
        },
        { transform: pose(0, 0, 1, -7 + turn * 187, 1 - turn, 0) },
      ];
    };
    const motion = moving.current.animate(flight(), {
      duration: 660,
      easing: "cubic-bezier(.34,.23,.2,1)",
      // Hold the spine pose after reversing until unmount, but let CSS tilt the open cover.
      fill: "backwards",
    });
    returnMotion.current = (finish) => {
      // The synchronized rate change is pending until the next animation frame.
      if (box.classList.contains("returning")) return;
      const r = slot.getBoundingClientRect();
      if (motion.currentTime === 0 || r.right <= 0 || r.left >= innerWidth)
        return finish();
      // Continue from the visible side, even halfway through a flip.
      // Both faces meet the same physical spine at 90 degrees.
      let turn = 0;
      if (motion.playState === "finished") {
        const rotor = box.querySelector(".case-rotor");
        const matrix = new DOMMatrixReadOnly(getComputedStyle(rotor).transform);
        turn = Math.acos(Math.max(-1, Math.min(1, matrix.m11))) / Math.PI;
      }
      box.classList.add("returning");
      motion.effect.setKeyframes(flight(turn));
      motion.onfinish = finish;
      motion.updatePlaybackRate(-1.55);
      motion.play();
    };
    return () => {
      returnMotion.current = null;
      motion.onfinish = null;
      motion.cancel();
    };
  }, [slot, returnMotion]);
  return (
    <aside
      className="edition"
      ref={target}
      aria-label={tr("抽出的碟盒")}
      data-face={flipped ? "back" : "front"}
    >
      <button
        className="case-hit"
        onClick={() => open("film")}
        aria-label={label(film) + tr(" · 查看影片与个人记录")}
        aria-describedby={flipped ? "sleeve-record" : undefined}
      >
        <span
          className="case-motion"
          ref={moving}
          style={{ "--paper-tone": color, "--print": ink }}
        >
          <span className="case-rotor">
            <Sleeve film={film} />
            <span className="case-front" aria-hidden={flipped}>
              {!loaded && (
                <span className="case-letterpress">
                  <small>
                    {film.poll
                      ? tr(rankLabel(film.poll))
                      : tr("帧藏　/　") + pad(film.spine)}
                  </small>
                  <b>{film.title}</b>
                  <small>{film.poll?.year ?? film.year}</small>
                </span>
              )}
              {src && (
                <img
                  src={src}
                  referrerPolicy="no-referrer"
                  alt={tr(kind)}
                  onLoad={() => setLoaded(true)}
                  onError={() => setSrc(src === local ? undefined : local)}
                  className={loaded ? "ready" : ""}
                />
              )}
            </span>
            <CaseBack
              {...{ film, entries, collection, rewatchSlip, wished, flipped }}
            />
          </span>
        </span>
        <span className="case-caption">
          {flipped
            ? tr("私人藏卡")
            : loaded
              ? tr(kind)
              : film.poll
                ? tr("榜单题签")
                : tr("编号题签")}
          <span>
            {tr("影片与记录")} <ArrowRight size={15} />
          </span>
        </span>
      </button>
      <button
        className="case-flip"
        aria-label={tr("翻转碟盒")}
        aria-pressed={flipped}
        aria-keyshortcuts="F"
        title={flipped ? tr("翻回封面 · F") : tr("翻到背面，查看私人藏卡 · F")}
        onClick={flip}
      >
        <ArrowsClockwise size={17} />
        <span>{flipped ? tr("封面") : tr("翻面")}</span>
      </button>
      <button
        className="case-return"
        onClick={dismiss}
        aria-label={tr("收回碟盒")}
        title={tr("收回碟盒 · Esc")}
      >
        <X size={18} />
      </button>
    </aside>
  );
}
