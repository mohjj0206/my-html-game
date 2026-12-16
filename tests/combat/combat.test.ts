import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/core/character/character";
import { calculateDamage, monsterAttack, playerAttack, skillForClass } from "../../src/core/combat/combat";
import { createMonster } from "../../src/core/combat/monsters";

describe("combat rules", () => {
  it("never deals less than one damage", () => {
    expect(calculateDamage(2, 99)).toBe(1);
  });

  it("uses class skills and deducts mana", () => {
    const character = createCharacter("mage");
    const result = playerAttack(character, createMonster("slime"), skillForClass("mage"));
    expect(result.damage).toBeGreaterThan(0);
    expect(result.character.mp).toBeLessThan(character.mp);
  });

  it("does not cast a skill when mana is insufficient", () => {
    const character = { ...createCharacter("mage"), mp: 0 };
    const result = playerAttack(character, createMonster("slime"), skillForClass("mage"));
    expect(result.damage).toBe(0);
    expect(result.monster.hp).toBe(48);
    expect(result.character.hp).toBe(character.hp);
  });

  it("clamps monster damage at zero HP", () => {
    const character = { ...createCharacter("mage"), hp: 1 };
    expect(monsterAttack(character, createMonster("wolf")).character.hp).toBe(0);
  });

  it("marks a monster defeated at zero HP", () => {
    const result = playerAttack({ ...createCharacter("warrior"), attack: 500 }, createMonster("slime"));
    expect(result.defeated).toBe(true);
    expect(result.monster.hp).toBe(0);
  });
});
