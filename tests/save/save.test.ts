import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/core/character/character";
import { acceptForestPatrol, createQuestJournal } from "../../src/core/quests/quests";
import { createGameSave, parseGameSave, SAVE_VERSION } from "../../src/core/save/save";

describe("versioned game save", () => {
  it("round-trips character, equipment, inventory and quest progress", () => {
    const character = { ...createCharacter("ranger"), level: 4, xp: 22, gold: 81, inventory: ["木弓", "治療藥水"], equipment: { weapon: "木弓", armor: null } };
    const quests = acceptForestPatrol(createQuestJournal());
    const save = createGameSave(character, quests, 123456);
    const loaded = parseGameSave(JSON.stringify(save));
    expect(loaded).toEqual(save);
    expect(loaded?.version).toBe(SAVE_VERSION);
  });

  it("rejects malformed, incomplete and unsupported future saves", () => {
    expect(parseGameSave("{broken")).toBeNull();
    expect(parseGameSave(JSON.stringify({ version: 99, savedAt: 1 }))).toBeNull();
    expect(parseGameSave(JSON.stringify({ version: SAVE_VERSION, savedAt: 1, character: {}, quests: {} }))).toBeNull();
  });

  it("rejects impossible character stats instead of loading corrupted progress", () => {
    const save = createGameSave(createCharacter(), createQuestJournal(), 10);
    const corrupted = { ...save, character: { ...save.character, hp: save.character.maxHp + 999 } };
    expect(parseGameSave(JSON.stringify(corrupted))).toBeNull();
  });

  it("copies mutable arrays and nested state to prevent save aliasing", () => {
    const character = createCharacter();
    const quests = createQuestJournal();
    const save = createGameSave(character, quests, 10);
    save.character.inventory.push("鐵劍");
    save.quests.forestPatrol.defeats = 2;
    expect(character.inventory).toHaveLength(0);
    expect(quests.forestPatrol.defeats).toBe(0);
  });
});
