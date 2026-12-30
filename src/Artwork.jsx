import { useEffect, useRef, useState } from "react";
import { alternate, thumbnail } from "./artwork.js";
import { bridge, availableArtwork } from "./runtime.js";

// Keep normal HTTP caching and stable URLs across page visits. Near the list,
// only start requests for the next few rows, not an entire 50-film page.
export function Artwork({ src, kind, local, fallback = [] }) {
  const img = useRef(null);
  const [visible, setVisible] = useState(kind !== "cover");
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const small = kind === "cover" ? thumbnail(src) : src;
  const candidates = [
    ...new Set(
      [local, small, alternate(src, kind), ...fallback].filter(
        availableArtwork,
      ),
    ),
  ];
  const url = candidates[attempt];
  // Douban serves its list images to the parent site, not to the extension
  // origin. A userscript already runs on that site and can load them directly.
  const viaPage =
    bridge?.poster &&
    url?.includes(".doubanio.com/view/photo/s_ratio_poster/") &&
    url.endsWith(".webp");
  const [poster, setPoster] = useState();
  useEffect(() => {
    if (!visible || !viaPage) return;
    let active = true;
    bridge.poster(url).then(
      (src) => {
        if (active) setPoster({ url, src });
      },
      () => {
        if (active) setAttempt(attempt + 1);
      },
    );
    return () => {
      active = false;
    };
  }, [visible, viaPage, url, attempt]);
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
      src={
        !visible
          ? undefined
          : viaPage
            ? poster?.url === url
              ? poster.src
              : undefined
            : url
      }
      onError={fail}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (
          kind === "logo" &&
          (image.naturalWidth < 150 ||
            image.naturalWidth <= image.naturalHeight)
        )
          return fail();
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
