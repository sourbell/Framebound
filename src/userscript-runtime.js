import catalog from "../public/catalog.json";

// Provided by the enclosing mount function, never published on Douban's window.
export const bridge = frameboundClient;
export const availableArtwork = Boolean;
export const installed = true;
export const loadCatalog = async () => catalog;
export const settings = {
  getItem: (key) => GM_getValue(key, null),
  setItem: (key, value) => GM_setValue(key, value),
};
// Only the extension may need to reconnect a stale iframe after an upgrade.
// Don't store even the selected film in Douban's sessionStorage.
export const tab = null;
export function onChange(key, refresh) {
  const id = GM_addValueChangeListener(key, (_, previous, value, remote) => {
    if (remote && value !== previous && value) refresh();
  });
  return () => GM_removeValueChangeListener(id);
}
