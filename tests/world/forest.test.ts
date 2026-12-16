import { describe, expect, it } from "vitest";
import { FOREST_MAP, FOREST_SLIME_START, FOREST_START, isForestWalkable } from "../../src/core/world/forest";
import { findPath } from "../../src/core/world/pathfinding";

describe("幽暗森林地圖", () => {
  it("uses a rectangular map with blocked tree borders", () => {
    const width = FOREST_MAP[0].length;
    expect(FOREST_MAP.every(row => row.length === width)).toBe(true);
    expect(FOREST_MAP[0].split("").every(tile => tile === "T")).toBe(true);
    expect(FOREST_MAP.at(-1)?.split("").every(tile => tile === "T")).toBe(true);
  });

  it("keeps the player start and monster spawn walkable and reachable", () => {
    expect(isForestWalkable(FOREST_START.col, FOREST_START.row)).toBe(true);
    expect(isForestWalkable(FOREST_SLIME_START.col, FOREST_SLIME_START.row)).toBe(true);
    expect(findPath(FOREST_START, FOREST_SLIME_START, isForestWalkable).length).toBeGreaterThan(0);
  });

  it("blocks the forest perimeter", () => {
    expect(isForestWalkable(0, 0)).toBe(false);
    expect(isForestWalkable(-1, 4)).toBe(false);
  });
});
