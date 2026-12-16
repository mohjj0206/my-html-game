import type { Character } from "../core/character/character";
import type { QuestJournal } from "../core/quests/quests";
import { createGameSave, parseGameSave } from "../core/save/save";

const SAVE_KEY = "chronicles-of-the-living-realm.save.v1";

export function loadBrowserSave(): ReturnType<typeof parseGameSave> {
  try {
    if (typeof window === "undefined") return null;
    const serialized = window.localStorage.getItem(SAVE_KEY);
    return serialized ? parseGameSave(serialized) : null;
  } catch {
    return null;
  }
}

export function saveBrowserGame(character: Character, quests: QuestJournal): boolean {
  try {
    if (typeof window === "undefined") return false;
    const save = createGameSave(character, quests);
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function clearBrowserSave(): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
