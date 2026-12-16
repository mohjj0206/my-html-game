import { describe, expect, it } from "vitest";
import { nextPlayerTile } from "../../src/core/player/movement";

const open = (col: number, row: number) => col >= 0 && row >= 0 && col < 5 && row < 5 && !(col === 2 && row === 2);

describe("player movement rules", () => {
  it("moves in all four screen directions", () => {
    const current = { col: 2, row: 2 };
    expect(nextPlayerTile(current, "up", open)).toEqual({ col: 1, row: 1 });
    expect(nextPlayerTile(current, "right", open)).toEqual({ col: 3, row: 1 });
    expect(nextPlayerTile(current, "down", open)).toEqual({ col: 3, row: 3 });
    expect(nextPlayerTile(current, "left", open)).toEqual({ col: 1, row: 3 });
  });

  it("rejects movement beyond map bounds and into obstacles", () => {
    expect(nextPlayerTile({ col: 0, row: 0 }, "up", open)).toBeNull();
    expect(nextPlayerTile({ col: 1, row: 1 }, "down", open)).toBeNull();
  });
});
