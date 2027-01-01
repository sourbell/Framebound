import css from "./imprint.css?inline";

// Kept separate from the library dictionaries so Douban pages only load
// the handful of labels used by the imprint.
const copy = {
  "zh-CN": {
    title: "帧藏印记",
    short: "帧藏",
    linkTitle: "在帧藏查看这部电影和我的记录",
    linkText: "我的记录 ↗",
    open: "在帧藏打开 ",
    inBox: " 套装内单片 ",
    tieName: "并列",
    setName: "CC 套装",
    captions: ["Criterion", "BFI 影评人", "BFI 导演", "TSPDT", "Letterboxd"],
    titles: [
      "Criterion Collection",
      "BFI 2022 影评人榜",
      "BFI 2022 导演榜",
      "TSPDT 2026 千片榜",
      "Letterboxd Top 500 · 2026 年末版",
    ],
  },
  "zh-TW": {
    title: "幀藏印記",
    short: "幀藏",
    linkTitle: "在幀藏檢視這部電影和我的紀錄",
    linkText: "我的紀錄 ↗",
    open: "在幀藏開啟 ",
    inBox: " 套裝內單片 ",
    tieName: "並列",
    setName: "CC 套裝",
    captions: ["Criterion", "BFI 影評人", "BFI 導演", "TSPDT", "Letterboxd"],
    titles: [
      "Criterion Collection",
      "BFI 2022 影評人榜",
      "BFI 2022 導演榜",
      "TSPDT 2026 千片榜",
      "Letterboxd Top 500 · 2026 年末版",
    ],
  },
  en: {
    title: "Framebound lists",
    short: "",
    linkTitle: "View this film and my history in Framebound",
    linkText: "My history ↗",
    open: "Open in Framebound: ",
    inBox: " box set ",
    tieName: "tied",
    setName: "CC box set",
    captions: [
      "Criterion",
      "BFI Critics",
      "BFI Directors",
      "TSPDT",
      "Letterboxd",
    ],
    titles: [
      "Criterion Collection",
      "BFI 2022 Critics’ poll",
      "BFI 2022 Directors’ poll",
      "TSPDT 2026 Top 1,000",
      "Letterboxd Top 500 · Year-end 2026",
    ],
  },
};
const channels = [
  "criterion",
  "bfi-2022-critics",
  "bfi-2022-directors",
  "tspdt-1000",
  "letterboxd-2026",
];

function link(id, source) {
  const a = document.createElement("a");
  a.href = "https://movie.douban.com/framebound#subject/" + id + "/" + source;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function describe(a, text) {
  a.title = text;
  a.setAttribute("aria-label", text);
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
  const head = document.createElement("div");
  const brand = document.createElement("strong");
  const word = document.createElement("em");
  word.textContent = "Framebound";
  const diary = link(id, "diary");
  head.append(brand, word, diary);
  const places = document.createElement("div");
  const labels = [];
  for (const [i, rank] of ranks.entries()) {
    if (!rank) continue;
    const source = channels[i];
    const box = i === 0 && rank < 0;
    const tie = i !== 0 && rank < 0;
    const number = "#" + Math.abs(rank);
    const a = link(id, source);
    const name = document.createElement("span");
    const caption = document.createTextNode("");
    name.append(caption);
    if (i) {
      const year = document.createElement("small");
      year.textContent = i >= 3 ? "2026" : "2022";
      name.append(year);
    }
    const value = document.createElement("b");
    value.textContent = number;
    const marker = tie && document.createElement("small");
    if (marker) value.append(marker);
    labels.push(({ open, inBox, setName, tieName, captions, titles }) => {
      caption.textContent = box ? setName : captions[i];
      describe(
        a,
        open +
          titles[i] +
          (box ? inBox : tie ? " " + tieName + " " : " ") +
          number,
      );
      if (marker) marker.textContent = tieName;
    });
    a.append(name, value);
    places.append(a);
  }
  nav.append(head, places);
  imprint.append(style, nav);
  function render(locale) {
    const { title, short, linkTitle, linkText } = copy[locale];
    imprint.lang = locale;
    nav.setAttribute("aria-label", title);
    brand.textContent = short;
    describe(diary, linkTitle);
    diary.textContent = linkText;
    for (const update of labels) update(copy[locale]);
  }
  render("zh-CN");
  info.after(imprint);
  return render;
}
