import type { ImportShelf } from "./csv";

const KEY = "trapiche-lista";

export interface SavedList {
  text: string;
  shelf: ImportShelf;
}

export function saveList(list: SavedList) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

export function savedList(): SavedList | null {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof list?.text === "string" && list.text.trim() ? list : null;
  } catch {
    return null;
  }
}

export function forgetList() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
