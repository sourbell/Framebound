import { useLayoutEffect, useRef } from "react";
import { group } from "./collection.js";

// Move the scrolling viewport, not its contents: even on a narrow screen a
// turn is one visible page, and the new selection can scroll independently.
export function useShelfTurn(range, select, rangeFor = group) {
  const frame = useRef(null);
  const number = useRef(null);
  const active = useRef(null);

  function settle() {
    active.current?.stop();
  }
  useLayoutEffect(() => settle, []);
  useLayoutEffect(() => {
    // A jump from another view or a surprise draw is not a manual turn.
    if (active.current && active.current.to !== range) settle();
  }, [range]);

  function turn(spine) {
    const next = rangeFor(spine);
    if (next === range) return select(spine);

    const direction = Math.sign(next - range);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const previous = active.current;
    const progress =
      previous?.animation.effect.getComputedTiming().progress ?? 1;
    const remaining = previous ? previous.distance * (1 - progress) : 0;
    // Coalesce rapid taps while the previous shelf is still mostly visible.
    if (
      previous?.direction === direction &&
      remaining > 0.5 &&
      !motion.matches
    ) {
      previous.to = next;
      return select(spine);
    }
    // A reversal starts from the current positions, even after several turns.
    const distance = previous?.from === next ? 1 - remaining : 1;
    settle();
    if (motion.matches || !distance) return select(spine);

    const timing = {
      duration: 420 * Math.sqrt(distance),
      easing: "cubic-bezier(.32,.02,.18,1)",
      fill: "both",
    };
    const slide = (node, start, end, label) =>
      node.animate(
        [start, end].map((x) => ({
          transform: "translateX(" + x * (label ? 128 : 100) + "%)",
          opacity: label ? 1 - Math.abs(x) : 1,
        })),
        timing,
      );

    // Only the incoming strip is managed by React and can receive input.
    // Capture once, immediately before select() replaces the visible works.
    const layers = [frame.current, number.current].map((viewport) => {
      const live = viewport.firstElementChild;
      const label = viewport === number.current;
      const old = live.cloneNode(true);
      old.inert = true;
      old.setAttribute("aria-hidden", "true");
      viewport.append(old);
      if (!label) old.scrollLeft = live.scrollLeft;
      const incoming = slide(live, direction * distance, 0, label);
      const outgoing = slide(
        old,
        direction * (distance - 1),
        -direction,
        label,
      );
      return { old, incoming, outgoing };
    });

    const animation = layers[0].incoming;
    const stop = () => {
      animation.onfinish = null;
      motion.removeEventListener("change", stop);
      for (const { old, incoming, outgoing } of layers) {
        old.remove();
        incoming.cancel();
        outgoing.cancel();
      }
      active.current = null;
    };
    active.current = {
      from: range,
      to: next,
      direction,
      distance,
      animation,
      stop,
    };
    animation.onfinish = stop;
    motion.addEventListener("change", stop);
    select(spine);
  }

  return { frame, number, turn, settle };
}
