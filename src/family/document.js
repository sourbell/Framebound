import { accountId } from "./account.js";
import { blank } from "../collection.js";
import { isPath } from "./art.js";

export const personalKey = "afterimage.v1.personal";
export const posterPrefix = "poster.v2:";
export const viewKey = "afterimage.v1.archiveView";
const prefs = new Set([
  viewKey,
  "afterimage.v1.catalogueSource",
  "afterimage.v1.catalogLayout",
  "afterimage.v1.seriesList",
  "afterimage.v1.player",
]);
export const syncKey = (key) =>
  key === personalKey ||
  prefs.has(key) ||
  /^poster\.v2:[\w.:-]{1,140}$/.test(key);
export const emptyDocument = (account) => ({
  schema: 1,
  account: accountId(account),
  personal: { ...blank(), account },
  posters: {},
  preferences: {},
});
const object = (v) => v && typeof v === "object" && !Array.isArray(v);
export function checkDocument(d) {
  const invalid = () => {
    throw Error("片库格式不完整，未替换已有记录。");
  };
  if (
    !object(d) ||
    d.schema !== 1 ||
    accountId(d.account) !== d.account ||
    !object(d.posters) ||
    !object(d.preferences) ||
    !object(d.personal) ||
    d.personal.account !== d.account ||
    !object(d.personal.bindings) ||
    !["synced", "syncedWishes", "local", "wishes"].every((k) =>
      Array.isArray(d.personal[k]),
    )
  )
    invalid();
  const ids = new Set();
  for (const item of [...d.personal.synced, ...d.personal.syncedWishes]) {
    if (!item?.id || typeof item.title !== "string" || ids.has(String(item.id)))
      invalid();
    ids.add(String(item.id));
  }
  for (const [key, value] of Object.entries(d.preferences))
    if (!prefs.has(key) || typeof value !== "string" || value.length > 8192)
      invalid();
  for (const [key, value] of Object.entries(d.posters))
    if (
      !key.startsWith(posterPrefix) ||
      !syncKey(key) ||
      !object(value) ||
      (value.path && !isPath(value.path))
    )
      invalid();
  return {
    schema: 1,
    account: d.account,
    personal: d.personal,
    posters: d.posters,
    preferences: d.preferences,
  };
}
export function setField(doc, key, value) {
  if (key === personalKey)
    doc.personal = { ...JSON.parse(value), account: doc.account };
  else if (prefs.has(key)) doc.preferences[key] = value;
  else if (syncKey(key)) doc.posters[key] = JSON.parse(value);
}
export function field(doc, key) {
  if (key === personalKey) return JSON.stringify(doc.personal);
  if (prefs.has(key)) return doc.preferences[key] ?? null;
  return doc.posters[key] ? JSON.stringify(doc.posters[key]) : null;
}

// Owner only, on an empty cloud library, after a specific browser is chosen.
// Never enumerate unrelated browser data, upload page checkpoints or login details.
export function legacyDocuments(storage) {
  const ids = JSON.parse(storage.getItem("framebound.family.members") || "[]");
  return ids.slice(0, 2).flatMap((id) => {
    const doc = emptyDocument(id);
    const prefix = "framebound.family.v1:" + id + ":";
    const raw = storage.getItem(prefix + personalKey);
    if (!raw) return [];
    doc.personal = JSON.parse(raw);
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(prefix)) {
        const key = k.slice(prefix.length);
        if (key !== personalKey && syncKey(key))
          setField(doc, key, storage.getItem(k));
      }
    }
    return [checkDocument(doc)];
  });
}
