import { describe, expect, it } from "vitest";
import { changeCharacterClass, createCharacter } from "../../src/core/character/character";
import { equipItem, useConsumable } from "../../src/core/inventory/items";

describe("character creation, equipment and consumables", () => {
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

  it("equips gear, applies its bonus and returns replaced gear to inventory", () => {
    const character = { ...createCharacter(), inventory: ["鐵劍", "木弓", "皮革護甲"] };
    const first = equipItem(character, "鐵劍");
    expect(first.success).toBe(true);
    expect(first.character.attack).toBe(character.attack + 4);
    const second = equipItem(first.character, "木弓");
    expect(second.character.attack).toBe(character.attack + 2);
    expect(second.character.inventory).toContain("鐵劍");
  });

  it("uses a healing potion once and clamps healing to maximum HP", () => {
    const character = { ...createCharacter(), hp: 110, inventory: ["治療藥水"] };
    const result = useConsumable(character, "治療藥水");
    expect(result.character.hp).toBe(character.maxHp);
    expect(result.character.inventory).toHaveLength(0);
    expect(useConsumable(result.character, "治療藥水").success).toBe(false);
  });
});
