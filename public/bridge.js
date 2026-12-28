(() => {
  if (
    location.protocol !== "chrome-extension:" ||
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
        ["synopsis", "wishPage", "mark"].includes(operation) &&
        response.error.includes("未能识别豆瓣「看过」页面")
      ) {
        error.code = "reload";
        error.message = "请重新加载帧藏扩展，并刷新当前页面。";
      }
      throw error;
    }
    return response.value;
  };

  function pause(signal) {
    return new Promise((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, 1800);
      signal?.addEventListener("abort", abort, { once: true });
    });
  }

  let busy = false;
  async function exclusive(work) {
    if (busy) throw new Error("正在同步，请稍候。");
    busy = true;
    try {
      return await work();
    } finally {
      busy = false;
    }
  }

  async function syncLists(slug, onProgress, signal, both) {
    signal?.throwIfAborted();
    const request = crypto.randomUUID();
    const cancel = () => rpc("cancel", { request }).catch(() => {});
    const ids = new Set();
    async function readList(list) {
      const films = [];
      let start = 0;
      let total;
      // A distinct operation keeps older scripts from returning watched
      // films when they do not yet support the wish list.
      const operation = list === "wish" ? "wishPage" : "page";
      for (let page = 1; ; page++) {
        signal?.throwIfAborted();
        const data = await rpc(operation, { request, slug, start });
        signal?.throwIfAborted();
        for (const film of data.films) {
          if (ids.has(film.id))
            throw new Error("豆瓣记录在同步期间有变动，请稍后重新同步。");
          ids.add(film.id);
          films.push(film);
        }
        if (total && data.total && total !== data.total)
          throw new Error("豆瓣分页发生变化，请稍后重新同步。");
        total = data.total || total;
        onProgress?.({
          page,
          total,
          count: films.length,
          ...(both && { list }),
        });
        signal?.throwIfAborted();
        if (data.next == null) {
          if (total && page !== total)
            throw new Error("豆瓣分页不完整，未替换本地记录。");
          return films;
        }
        start = data.next;
        await pause(signal);
      }
    }
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      const watched = await readList("collect");
      if (!both) return watched;
      await pause(signal);
      const wishes = await readList("wish");
      return { watched, wishes };
    } catch (error) {
      signal?.throwIfAborted();
      throw error;
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  }

  window.criterionBridge = Object.freeze({
    currentUser: () => rpc("identity"),
    synopsis: (id) => rpc("synopsis", { id }),
    sync: (slug, onProgress, signal) =>
      exclusive(() => syncLists(slug, onProgress, signal, false)),
    syncAll: (slug, onProgress, signal) =>
      exclusive(() => syncLists(slug, onProgress, signal, true)),
    mark: (slug, id, interest) =>
      exclusive(() => {
        const submit = () => rpc("mark", { slug, id, interest });
        // Serialise changes across archive tabs as well as within this frame.
        return globalThis.navigator?.locks
          ? navigator.locks.request(
              "frame:mark:" + id,
              { ifAvailable: true },
              (lock) => {
                if (!lock)
                  throw new Error("另一页正在标记这部影片，请稍后核对。");
                return submit();
              },
            )
          : submit();
      }),
  });
})();
