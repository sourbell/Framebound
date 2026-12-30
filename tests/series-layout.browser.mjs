// In the dev preview, open SERIES → 全部收录, then run:
// await (await import("/tests/series-layout.browser.mjs")).checkSeriesWall()
// Measure actual painted frames: a DOM-only test misses a one-frame reflow.
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export async function checkSeriesWall(steps = 1) {
  const first = () => document.querySelector(".tv-grid .tv-print");
  const current = () =>
    document.querySelector(".tv-grid [aria-pressed=true] strong")?.textContent;
  if (!first() || !current()) throw Error("Open the series shelf first");
  await document.fonts.ready;
  await Promise.allSettled(
    document
      .getAnimations()
      .filter((a) => a.effect?.target?.matches(".tv-grid"))
      .map((a) => a.finished),
  );
  const y = first().getBoundingClientRect().top;
  for (const direction of ["下一部剧", "上一部剧"]) {
    for (let i = 0; i < steps; i++) {
      const from = current();
      const arrow = document.querySelector(`button[aria-label="${direction}"]`);
      if (!arrow || arrow.disabled) throw Error("Start from the first show");
      arrow.click();
      for (let j = 0; j < 12; j++) {
        await frame();
        const actual = first().getBoundingClientRect().top;
        if (Math.abs(actual - y) > 0.5) {
          throw Error(
            `${from} → ${current()}: poster wall ${y}px → ${actual}px`,
          );
        }
        const heading = document.querySelector(".tv-feature h1");
        if (
          heading.querySelector("span").offsetHeight >
          heading.clientHeight + 1
        )
          throw Error(`${current()}: title overflows into adjacent text`);
      }
      if (current() === from) throw Error("Selection did not change");
    }
  }
  return { switches: steps * 2, y };
}
