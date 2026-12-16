import { describe, expect, it } from "vitest";
import { createMonster } from "../../src/core/combat/monsters";
import { FOREST_START, isForestWalkable } from "../../src/core/world/forest";
import { findPath } from "../../src/core/world/pathfinding";
import { chooseForestEncounterSpawn, forestMonsterForWave, scaleMonsterForWave } from "../../src/core/world/encounters";

describe("forest encounters", () => {
  it("spawns at a reachable tile away from the player and occupied residents", () => {
    const occupied = [{ col: 12, row: 8 }, { col: 13, row: 9 }];
    const spawn = chooseForestEncounterSpawn(FOREST_START, occupied, () => 0.5);
    expect(Math.abs(spawn.col - FOREST_START.col) + Math.abs(spawn.row - FOREST_START.row)).toBeGreaterThanOrEqual(4);
    expect(occupied).not.toContainEqual(spawn);
    expect(isForestWalkable(spawn.col, spawn.row)).toBe(true);
    expect(findPath(FOREST_START, spawn, isForestWalkable).length).toBeGreaterThan(0);
  });

  it("clamps random values and returns deterministic edge candidates", () => {
    const first = chooseForestEncounterSpawn(FOREST_START, [], () => -1);
    const second = chooseForestEncounterSpawn(FOREST_START, [], () => 0);
    const last = chooseForestEncounterSpawn(FOREST_START, [], () => 1);
    expect(first).toEqual(second);
    expect(last).not.toEqual(first);
  });

  it("uses slimes for the first two waves and a wolf every third wave", () => {
    expect([1, 2, 3, 4, 5, 6].map(forestMonsterForWave)).toEqual([
      "slime", "slime", "wolf", "slime", "slime", "wolf"
    ]);
  });

  it("scales later encounters without changing the early game", () => {
    const base = createMonster("slime");
    expect(scaleMonsterForWave(base, 2)).toEqual(base);
    const later = scaleMonsterForWave(base, 4);
    expect(later.maxHp).toBe(54);
    expect(later.hp).toBe(54);
    expect(later.attack).toBe(base.attack + 2);
    expect(later.xpReward).toBe(base.xpReward + 8);
    expect(later.goldMax).toBe(base.goldMax + 2);
  });
});
