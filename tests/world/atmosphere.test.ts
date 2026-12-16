import { describe, expect, it } from "vitest";
import { getWorldAtmosphere } from "../../src/core/world/atmosphere";
describe("world day and night atmosphere", () => {
  it("uses distinct night, dawn, day and dusk phases", () => {
    expect(getWorldAtmosphere(120).phase).toBe("night");
    expect(getWorldAtmosphere(360).phase).toBe("dawn");
    expect(getWorldAtmosphere(720).phase).toBe("day");
    expect(getWorldAtmosphere(1080).phase).toBe("dusk");
  });
  it("keeps daylight subtle and makes night visibly darker", () => {
    expect(getWorldAtmosphere(720).alpha).toBeLessThan(0.03);
    expect(getWorldAtmosphere(120).alpha).toBeGreaterThan(0.2);
  });
  it("smoothly interpolates ambient tint through dawn and dusk", () => {
    expect(getWorldAtmosphere(360).alpha).toBeLessThan(getWorldAtmosphere(300).alpha);
    expect(getWorldAtmosphere(360).alpha).toBeGreaterThan(getWorldAtmosphere(420).alpha);
    expect(getWorldAtmosphere(1140).alpha).toBeGreaterThan(getWorldAtmosphere(1020).alpha);
  });
  it("wraps at midnight and safely handles invalid input", () => {
    expect(getWorldAtmosphere(-1)).toEqual(getWorldAtmosphere(1439));
    expect(getWorldAtmosphere(1440)).toEqual(getWorldAtmosphere(0));
    expect(getWorldAtmosphere(Number.NaN)).toEqual(getWorldAtmosphere(480));
  });
});
