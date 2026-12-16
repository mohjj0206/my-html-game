import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/core/character/character";
import { createMonster } from "../../src/core/combat/monsters";
import { grantExperience, rollLoot } from "../../src/core/progression/progression";

describe("character progression and rewards", () => {
  it("levels up and increases attributes when the threshold is reached", () => {
    const character = createCharacter("warrior");
    const result = grantExperience(character, 100);
    expect(result.levelsGained).toBe(1);
    expect(result.character.level).toBe(2);
    expect(result.character.maxHp).toBe(142);
    expect(result.character.hp).toBe(142);
    expect(result.character.xpToNext).toBe(200);
  });

  it("supports gaining multiple levels from one reward", () => {
    const result = grantExperience(createCharacter(), 300);
    expect(result.character.level).toBe(3);
    expect(result.levelsGained).toBe(2);
  });

  it("can roll useful consumable and equipment drops", () => {
    const wolf = createMonster("wolf");
    const values = [0.5, 0.35];
    let index = 0;
    expect(rollLoot(wolf, () => values[index++]).item).toBe("皮革護甲");
  });

  it("can drop weapons that the player can equip", () => {
    const slime = createMonster("slime");
    const values = [0.1, 0.5];
    let index = 0;
    expect(rollLoot(slime, () => values[index++]).item).toBe("鐵劍");
  });

  it("guarantees an elite token from elite monster loot", () => {
    const elite = { ...createMonster("wolf"), elite: true };
    const values = [0.99, 0.99];
    let index = 0;
    expect(rollLoot(elite, () => values[index++]).item).toBe("精英徽記");
  });

  it("rolls bounded deterministic gold and item drops", () => {
    const monster = createMonster("slime");
    const values = [0.99, 0.1];
    let index = 0;
    const reward = rollLoot(monster, () => values[index++]);
    expect(reward.gold).toBe(7);
    expect(reward.item).toBe("黏液核心");
  });
});
