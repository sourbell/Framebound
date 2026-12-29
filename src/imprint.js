import css from "./imprint.css?inline";

const channels = [
  ["criterion", "Criterion", "Criterion Collection"],
  ["bfi-2022-critics", "BFI 影评人", "BFI 2022 影评人榜"],
  ["bfi-2022-directors", "BFI 导演", "BFI 2022 导演榜"],
  ["tspdt-1000", "TSPDT", "TSPDT 2026 千片榜"],
];

function link(id, source, label) {
  const a = document.createElement("a");
  a.href = "https://movie.douban.com/framebound#subject/" + id + "/" + source;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.title = label;
  a.setAttribute("aria-label", label);
  return a;
}

// Called on ordinary pages only. No user state or network requests here.
export function addImprint() {
  const id = /^\/subject\/([1-9]\d{0,11})\/?$/.exec(location.pathname)?.[1];
  if (!id || document.querySelector("[data-framebound-imprint]")) return;
  const info = document.querySelector("#content .article .subject #info");
  if (!info) return;
  const canonical = document.querySelector('meta[property="og:url"]')?.content;
  if (
    canonical &&
    canonical.replace(/\/$/, "") !== location.origin + "/subject/" + id
  )
    return;
  const ranks = JSON.parse(__FRAMEBOUND_IMPRINTS__)[id];
  if (!ranks) return;

  const imprint = document.createElement("div");
  imprint.setAttribute("data-framebound-imprint", "");
  const style = document.createElement("style");
  style.textContent = css;
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "帧藏印记");
  const head = document.createElement("div");
  const brand = document.createElement("strong");
  brand.textContent = "帧藏";
  const word = document.createElement("em");
  word.textContent = "Framebound";
  const diary = link(id, "diary", "在帧藏查看这部电影和我的记录");
  diary.textContent = "我的记录 ↗";
  head.append(brand, word, diary);
  const places = document.createElement("div");
  for (const [i, rank] of ranks.entries()) {
    if (!rank) continue;
    const [source, caption, title] = channels[i];
    const box = i === 0 && rank < 0;
    const tie = i !== 0 && rank < 0;
    const number = "#" + Math.abs(rank);
    const a = link(
      id,
      source,
      "在帧藏打开 " +
        title +
        (box ? " 套装内单片 " : tie ? " 并列 " : " ") +
        number,
    );
    const name = document.createElement("span");
    name.textContent = box ? "CC 套装" : caption;
    if (i) {
      const year = document.createElement("small");
      year.textContent = i === 3 ? "2026" : "2022";
      name.append(year);
    }
    const value = document.createElement("b");
    value.textContent = number;
    if (tie) {
      const marker = document.createElement("small");
      marker.textContent = "并列";
      value.append(marker);
    }
    a.append(name, value);
    places.append(a);
  }
  nav.append(head, places);
  imprint.append(style, nav);
  info.after(imprint);
}
