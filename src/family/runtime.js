import { openShelf } from "./session.js";
import { libraryFor } from "./library.js";
import { cloud, isHosted } from "./cloud.js";
export { availableArtwork } from "./art.js";

// One tab stays attached to one person for its entire lifetime, including
// callbacks that finish after another tab has switched household members.
export const installed = true;
export const hosted = isHosted;
export const bridge = null,
  tab = null;
let catalog;
export const loadCatalog = () =>
  (catalog ??= fetch("./catalog.json").then((r) => r.json()));
function open() {
  try {
    if (hosted) {
      const active = cloud?.document?.account;
      if (!active) throw Error("login required");
      return { active, library: libraryFor(active, cloud.store) };
    }
    const shelf = openShelf(window.localStorage, window.sessionStorage);
    const active = shelf.current();
    const library = active && libraryFor(active, window.localStorage);
    return { shelf, active, library };
  } catch {
    return {
      error: "无法读取此浏览器的本机存储，请允许网站保存数据，然后再试。",
    };
  }
}
export const { shelf, active, library, error } = open();
export const settings = library?.settings;
export function onChange(key, refresh) {
  function changed(event) {
    if (!hosted && event.key === library.prefix + key && event.newValue)
      refresh();
  }
  window.addEventListener("storage", changed);
  window.addEventListener("family-sync", refresh);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("family-sync", refresh);
  };
}
