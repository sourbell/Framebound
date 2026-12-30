// The userscript build supplies this interface from its private sandbox.
// Defer storage access: browsers may reject access even before the first read.
export const bridge = globalThis.window?.criterionBridge;
export const availableArtwork = Boolean;
export const installed = globalThis.location?.protocol === "chrome-extension:";
export const loadCatalog = () => fetch("./catalog.json").then((r) => r.json());
export const settings = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
export const tab = {
  getItem: (key) => sessionStorage.getItem(key),
  setItem: (key, value) => sessionStorage.setItem(key, value),
  removeItem: (key) => sessionStorage.removeItem(key),
};
export function onChange(key, refresh) {
  const listener = (event) => {
    if (event.key === key && event.newValue) refresh();
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}
