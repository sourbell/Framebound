import { mountDouban } from "./douban-client.js";

// A script manager can inject after Douban's 404 has started its 3s interval.
// document.open() replaces the DOM but does not destroy that page's timers.
// Only suppress its one automatic trip to the home page, never a link,
// a user action or a history traversal. Background tabs can delay the timer.
function guardCountdown() {
  const nav = window.navigation;
  if (!nav) return;
  function onNavigate(event) {
    if (
      !event.cancelable ||
      event.userInitiated ||
      event.sourceElement ||
      !["push", "replace"].includes(event.navigationType) ||
      event.destination.url !== location.origin + "/"
    )
      return;
    event.preventDefault();
    nav.removeEventListener("navigate", onNavigate);
  }
  nav.addEventListener("navigate", onNavigate);
}

// The build puts renderFramebound and this bootstrap in one private closure.
// Ordinary movie pages get just the navigation link and public list imprints.
mountDouban("帧藏 · Framebound", (client) => {
  const countdown = document.getElementById("f3s");
  document.open();
  document.write(
    '<!doctype html><html lang="zh-CN" data-framebound-userscript><head>' +
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0c0a09">' +
      '<title>帧藏 · Framebound</title></head><body><div id="root"></div></body></html>',
  );
  document.close();
  if (countdown) guardCountdown();
  renderFramebound(client);
});
