import { describe, expect, it } from "vitest";
import { findPath } from "../../src/core/world/pathfinding";

const open = (col: number, row: number) => col >= 0 && row >= 0 && col < 8 && row < 8 && !(col === 3 && row === 3);

describe("isometric pathfinding", () => {
  it("finds a walkable route using isometric movement directions", () => {
    const path = findPath({ col: 1, row: 1 }, { col: 4, row: 4 }, open);
    expect(path.length).toBeGreaterThan(0);
    expect(path.at(-1)).toEqual({ col: 4, row: 4 });
    expect(path.every(point => open(point.col, point.row))).toBe(true);
  });

  it("does not cross blocked tiles or occupied tiles", () => {
    const path = findPath({ col: 1, row: 1 }, { col: 4, row: 4 }, open, new Set(["2,2"]));
    expect(path).not.toContainEqual({ col: 2, row: 2 });
    expect(path.at(-1)).toEqual({ col: 4, row: 4 });
  });

  it("returns an empty route for an unreachable or invalid destination", () => {
    expect(findPath({ col: 1, row: 1 }, { col: 3, row: 3 }, open)).toEqual([]);
    expect(findPath({ col: 1, row: 1 }, { col: 20, row: 20 }, open)).toEqual([]);
  });
});
