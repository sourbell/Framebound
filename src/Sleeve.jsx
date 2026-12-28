import { memo, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, X } from "@phosphor-icons/react";
import { label, pad, rankNumber, rankLabel } from "./collection.js";
import { coverArt } from "./catalogue.js";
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

// Animate relative to the real slot, including a scrolled, partial last shelf.
// The front art never has to finish loading for the pull to work.
export function PulledCase({ film, slot, dismiss, returnMotion, open }) {
  const target = useRef(null);
  const moving = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const { color, ink, cover, local, kind = "发行封面" } = coverArt(film, true);
  const [src, setSrc] = useState(cover ?? local);
  useLayoutEffect(() => {
    const box = target.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const flight = () => {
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
          transform: pose(x * 0.53, y * 0.32, 0.81, 57, -3, spineDepth * 0.65),
          offset: 0.57,
        },
        { transform: pose(0, 0, 1, -7, 1, 0) },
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
      box.classList.add("returning");
      motion.effect.setKeyframes(flight());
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
    <aside className="edition" ref={target} aria-label="抽出的碟盒">
      <button
        className="case-hit"
        onClick={() => open("film")}
        aria-label={label(film) + " · 查看影片与个人记录"}
      >
        <span
          className="case-motion"
          ref={moving}
          style={{ "--paper-tone": color, "--print": ink }}
        >
          <Sleeve film={film} />
          <span className="case-front">
            {!loaded && (
              <span className="case-letterpress">
                <small>
                  {film.poll
                    ? rankLabel(film.poll)
                    : "帧藏　/　" + pad(film.spine)}
                </small>
                <b>{film.title}</b>
                <small>{film.poll?.year ?? film.year}</small>
              </span>
            )}
            {src && (
              <img
                src={src}
                referrerPolicy="no-referrer"
                alt={kind}
                onLoad={() => setLoaded(true)}
                onError={() => setSrc(src === local ? undefined : local)}
                className={loaded ? "ready" : ""}
              />
            )}
          </span>
        </span>
        <span className="case-caption">
          {loaded ? kind : film.poll ? "榜单题签" : "编号题签"}
          <span>
            影片与记录 <ArrowRight size={15} />
          </span>
        </span>
      </button>
      <button
        className="case-return"
        onClick={dismiss}
        aria-label="收回碟盒"
        title="收回碟盒 · Esc"
      >
        <X size={18} />
      </button>
    </aside>
  );
}
