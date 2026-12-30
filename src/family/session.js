import { accountId } from "./account.js";
const recent = "framebound.family.members",
  active = "framebound.family.active";
export function openShelf(storage, tab) {
  function members() {
    try {
      const list = JSON.parse(storage.getItem(recent));
      return Array.isArray(list) ? list.map(accountId).slice(0, 2) : [];
    } catch {
      return [];
    }
  }
  function current() {
    const id = tab.getItem(active) ?? members()[0];
    if (!id) return null;
    tab.setItem(active, id);
    return accountId(id);
  }
  function enter(input) {
    const id = accountId(input);
    storage.setItem(
      recent,
      JSON.stringify([id, ...members().filter((n) => n !== id)].slice(0, 2)),
    );
    tab.setItem(active, id);
    return id;
  }
  return { members, enter, current };
}
