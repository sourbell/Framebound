import { mountDouban } from "./douban-client.js";

// The build puts renderFramebound and this bootstrap in one private closure.
// Ordinary movie pages only need the navigation link.
mountDouban("帧藏 · Framebound", (client) => {
  document.open();
  document.write(
    '<!doctype html><html lang="zh-CN" data-framebound-userscript><head>' +
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0c0a09">' +
      '<title>帧藏 · Framebound</title></head><body><div id="root"></div></body></html>',
  );
  document.close();
  renderFramebound(client);
});
