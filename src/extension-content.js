import { createDoubanHandler, routeDouban } from "./douban-client.js";
import { parseImprint } from "./imprintLink.js";
import { readPoster } from "./douban-poster.js";
import {
  brandNames,
  browserLanguage,
  resolveLanguage,
  watchExtensionLanguage,
} from "./language.js";

function listenForLanguage(render) {
  // Only the UI preference is shared with our inserts on movie pages.
  const paint = (choice) => render(resolveLanguage(choice, browserLanguage()));
  paint("auto");
  watchExtensionLanguage(paint);
}

const name = chrome.runtime.getManifest().name;
routeDouban(
  name,
  () => {
    const target = parseImprint(location.hash) ? location.hash : "";
    // Replace Douban's redirecting 404 before its scripts run. Aborting the
    // navigation at document_start can leave the tab waiting for its first paint.
    // Complete a new, static document stream; keep all personal UI in the frame.
    document.open();
    document.write(
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head>' +
        '<body style="margin:0;background:#100f0e;overflow:hidden"></body></html>',
    );
    document.close();
    document.title = name;
    const frame = document.createElement("iframe");
    frame.setAttribute("data-framebound-extension", "");
    frame.title = document.title;
    frame.allow = "clipboard-write 'src'";
    frame.style.cssText = "display:block;border:0;width:100%;height:100vh";
    frame.src = chrome.runtime.getURL("index.html") + target;
    document.body.append(frame);
    listenForLanguage((locale) => {
      document.documentElement.lang = locale;
      document.title = frame.title = brandNames[locale];
    });
    // The host document is otherwise empty. Route the first arrow key into
    // the atlas without waiting for a mouse click, only on /framebound.
    frame.focus({ preventScroll: true });

    const receive = createDoubanHandler();
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (
        sender.id !== chrome.runtime.id ||
        message?.channel !== "criterion:sync"
      )
        return;
      const result =
        message.operation === "poster"
          ? readPoster(message.url)
          : receive(message);
      result.then(
        (value) => reply({ value }),
        (error) => reply({ error: error.message, code: error.code }),
      );
      return true;
    });
  },
  listenForLanguage,
);
