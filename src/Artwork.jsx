import { useEffect, useRef, useState } from "react";
import { alternate, thumbnail } from "./artwork.js";

// Keep normal HTTP caching and stable URLs across page visits. Near the list,
// only start requests for the next few rows, not an entire 50-film page.
export function Artwork({ src, kind, local }) {
  const img = useRef(null);
  const [visible, setVisible] = useState(kind !== "cover");
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const small = kind === "cover" ? thumbnail(src) : src;
  const candidates = [local, small, alternate(src, kind)].filter(Boolean);
  const url = candidates[attempt];
  useEffect(() => {
    if (visible || !img.current) return;
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "220px 0px" },
    );
    observer.observe(img.current);
    return () => observer.disconnect();
  }, [visible]);
  if (!url) return null;
  const fail = () => {
    setAttempt(attempt + 1);
  };
  return (
    <img
      ref={img}
      alt=""
      referrerPolicy="no-referrer"
      decoding="async"
      fetchPriority={kind === "cover" ? "low" : "high"}
      className={loaded ? "art-ready" : "art-pending"}
      src={visible ? url : undefined}
      onError={fail}
      onLoad={(event) => {
        const image = event.currentTarget;
        // The official TSPDT stills are square, unlike portrait movie posters.
        if (
          kind === "backdrop" &&
          image.naturalWidth <= image.naturalHeight &&
          !(
            image.naturalWidth === image.naturalHeight &&
            src.startsWith(
              "https://theyshootpictures.com/resources/GF1000_Images_New/",
            )
          )
        )
          return fail();
        setLoaded(true);
      }}
    />
  );
}
