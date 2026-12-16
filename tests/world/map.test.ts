import { describe, expect, it } from "vitest";
import { isWalkable, screenToTile, tileKindAt, tileToScreen, VILLAGE_MAP } from "../../src/core/world/map";

describe("village map", () => {
  it("has a rectangular map with a blocked tree perimeter", () => {
    const width = VILLAGE_MAP[0].length;
    expect(VILLAGE_MAP.every(row => row.length === width)).toBe(true);
    expect(VILLAGE_MAP[0].split("").every(tile => tile === "T")).toBe(true);
    expect(VILLAGE_MAP.at(-1)?.split("").every(tile => tile === "T")).toBe(true);
  });

  it("distinguishes paths, grass and impassable trees", () => {
    expect(tileKindAt(8, 7)).toBe("path");
    expect(tileKindAt(10, 8)).toBe("grass");
    expect(tileKindAt(0, 0)).toBe("tree");
    expect(isWalkable(10, 8)).toBe(true);
    expect(isWalkable(0, 0)).toBe(false);
    expect(isWalkable(-1, 4)).toBe(false);
    expect(isWalkable(2, 99)).toBe(false);
  });

  it("round-trips tile and isometric screen coordinates", () => {
    for (const point of [{ col: 10, row: 8 }, { col: 8, row: 7 }, { col: 14, row: 9 }]) {
      const screen = tileToScreen(point);
      expect(screenToTile(screen.x, screen.y)).toEqual(point);
    }
  });
});
