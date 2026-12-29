chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: "https://movie.douban.com/framebound" });
});

// Only the packaged UI may talk to the isolated script in its own parent tab.
// No externally_connectable, window messages, cookie access or tabs permission.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (
    sender.id !== chrome.runtime.id ||
    // A subject deep link changes only the fragment, never the document.
    sender.url?.split("#", 1)[0] !== chrome.runtime.getURL("index.html") ||
    !sender.tab ||
    !(sender.frameId > 0) ||
    message?.channel !== "criterion:sync"
  )
    return;

  chrome.tabs
    .sendMessage(sender.tab.id, message, { frameId: 0 })
    .then(reply, () =>
      reply({ code: "reload", error: "与豆瓣页面的连接已断开，请刷新页面。" }),
    );
  return true;
});
