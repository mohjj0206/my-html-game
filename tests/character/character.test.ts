import { describe, expect, it } from "vitest";
import { changeCharacterClass, createCharacter } from "../../src/core/character/character";

describe("character creation and classes", () => {
  it("creates balanced starting stats for all three classes", () => {
    const warrior = createCharacter("warrior");
    const mage = createCharacter("mage");
    const ranger = createCharacter("ranger");
    expect(warrior.maxHp).toBeGreaterThan(mage.maxHp);
    expect(mage.maxMp).toBeGreaterThan(warrior.maxMp);
    expect(ranger.attack).toBeGreaterThan(mage.attack);
  });

  it("changes class without losing level, experience, gold or items", () => {
    const character = { ...createCharacter("warrior"), level: 3, xp: 25, gold: 12, inventory: ["黏液核心"] };
    const changed = changeCharacterClass(character, "mage");
    expect(changed.classId).toBe("mage");
    expect(changed.level).toBe(3);
    expect(changed.xp).toBe(25);
    expect(changed.gold).toBe(12);
    expect(changed.inventory).toEqual(["黏液核心"]);
  });
});
