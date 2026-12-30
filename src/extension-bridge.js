import { createDoubanClient } from "./douban-client.js";

(() => {
  if (
    globalThis.location?.protocol !== "chrome-extension:" ||
    !globalThis.chrome?.runtime?.id
  )
    return;

  const disconnected = () =>
    Object.assign(new Error("帧藏与豆瓣页面的连接已断开，请刷新页面。"), {
      code: "reload",
    });

  const rpc = async (operation, fields = {}) => {
    // The frame can outlive an extension update. Only transport failures
    // belong here: a reply from Douban may require very different action.
    let response;
    try {
      const runtime = globalThis.chrome?.runtime;
      if (!runtime?.id) throw disconnected();
      response = await runtime.sendMessage({
        channel: "criterion:sync",
        operation,
        ...fields,
      });
    } catch {
      // A dropped reply doesn't tell us whether a mark reached Douban.
      // Never replay it automatically, even when the worker is back.
      throw disconnected();
    }
    if (!response || response.error?.includes("与豆瓣页面的连接已断开"))
      throw disconnected();
    if (response?.error) {
      const error = new Error(response.error);
      if (response.code) error.code = response.code;
      // A refreshed iframe can still be talking to the previous content
      // script until the unpacked extension itself has been reloaded.
      if (
        ["synopsis", "wishPage", "mark", "readReview", "writeReview"].includes(
          operation,
        ) &&
        response.error.includes("未能识别豆瓣「看过」页面")
      ) {
        error.code = "reload";
        error.message = "请重新加载帧藏扩展，并刷新当前页面。";
      }
      throw error;
    }
    return response.value;
  };

  const pending = new Map();
  window.criterionBridge = Object.freeze({
    ...createDoubanClient(rpc),
    poster(url) {
      if (!pending.has(url))
        pending.set(
          url,
          rpc("poster", { url }).finally(() => pending.delete(url)),
        );
      return pending.get(url);
    },
  });
})();
