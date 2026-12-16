import { describe, expect, it } from "vitest";
import { VILLAGE_RESIDENTS } from "../../src/core/actors/residents";
import { isWalkable } from "../../src/core/world/map";
import { findPath } from "../../src/core/world/pathfinding";

describe("village residents", () => {
  it("defines named residents with dialogue and daily routes", () => {
    expect(VILLAGE_RESIDENTS).toHaveLength(3);
    for (const resident of VILLAGE_RESIDENTS) {
      expect(resident.name.length).toBeGreaterThan(0);
      expect(resident.greeting.length).toBeGreaterThan(10);
      expect(resident.route.length).toBeGreaterThan(1);
      expect(isWalkable(resident.start.col, resident.start.row)).toBe(true);
      expect(resident.route.every(point => isWalkable(point.col, point.row))).toBe(true);
    }
  });

  it("keeps every patrol waypoint reachable on the isometric grid", () => {
    for (const resident of VILLAGE_RESIDENTS) {
      for (let index = 0; index < resident.route.length; index += 1) {
        const current = resident.route[index];
        const next = resident.route[(index + 1) % resident.route.length];
        expect(findPath(current, next, isWalkable).length).toBeGreaterThan(0);
      }
    }
  });

  it("uses unique resident IDs", () => {
    expect(new Set(VILLAGE_RESIDENTS.map(resident => resident.id)).size).toBe(VILLAGE_RESIDENTS.length);
  });
});
