import { useLayoutEffect, useRef } from "react";

export function useFittedTitle(title) {
  const titleRef = useRef(null);
  useLayoutEffect(() => {
    const node = titleRef.current;
    const frame = node.parentElement;
    // Fit the real type, including accents, to the fixed title area.
    // Let the browser balance the lines instead of condensing letterforms.
    const fit = () => {
      let high = Math.floor(parseFloat(getComputedStyle(frame).fontSize));
      let low = 12;
      const height = frame.clientHeight;
      while (low < high) {
        const size = Math.ceil((high + low) / 2);
        node.style.fontSize = size + "px";
        if (
          node.offsetHeight <= height &&
          node.scrollWidth <= frame.clientWidth
        )
          low = size;
        else high = size - 1;
      }
      node.style.fontSize = low + "px";
    };
    const observer = new ResizeObserver(fit);
    document.fonts.ready.then(() => {
      if (node.isConnected) fit();
    });
    observer.observe(frame);
    fit();
    return () => observer.disconnect();
  }, [title]);
  return titleRef;
}
