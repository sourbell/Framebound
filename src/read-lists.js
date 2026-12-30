// One pagination and completeness policy for the two transports.
export function listReader(rpc, interval = 1800) {
  function pause(signal) {
    return new Promise((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, interval);
      signal?.addEventListener("abort", abort, { once: true });
    });
  }

  async function syncLists(slug, onProgress, signal, both) {
    signal?.throwIfAborted();
    const request = crypto.randomUUID();
    const cancel = () => rpc("cancel", { request }).catch(() => {});
    const ids = new Set();
    async function readList(list) {
      const films = [];
      let omitted = 0;
      let start = 0,
        page = 1;
      let total, category, expected, firstIds;
      // A distinct operation keeps older scripts from returning watched
      // films when they do not yet support the wish list.
      const operation = list === "wish" ? "wishPage" : "page";
      for (;;) {
        signal?.throwIfAborted();
        const data = await rpc(operation, {
          request,
          slug,
          start,
          category,
          page,
        });
        signal?.throwIfAborted();
        if (data.split && !category && !start) {
          category = "movie";
          expected = data.expected;
          firstIds = data.films.map((r) => r.id);
          await pause(signal);
          continue;
        }
        omitted += data.omitted ?? 0;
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
          ...(category && { category, expected }),
        });
        signal?.throwIfAborted();
        if (data.next == null) {
          if (total && page !== total)
            throw new Error("豆瓣分页不完整，未替换本地记录。");
          if (category === "movie") {
            start = 0;
            page = 1;
            total = undefined;
            category = "tv";
            await pause(signal);
            continue;
          }
          if (!category) return films;
          const received = new Set(films.map((r) => r.id));
          if (
            expected !== films.length + omitted ||
            firstIds.some((id) => !received.has(id))
          )
            throw new Error("豆瓣分类结果与全部条目不一致，未替换本地记录。");
          return films.sort((a, b) => b.date.localeCompare(a.date));
        }
        start = data.next;
        page++;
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
  return syncLists;
}
