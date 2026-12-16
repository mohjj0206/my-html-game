import { describe, expect, it } from "vitest";
import { getWeatherActivityModifier, getWorldWeather } from "../../src/core/world/weather";

describe("world weather and AI response", () => {
  it("provides clear, cloudy, rainy and foggy periods on the shared world clock", () => {
    expect(getWorldWeather(420).kind).toBe("clear");
    expect(getWorldWeather(660).kind).toBe("cloudy");
    expect(getWorldWeather(780).kind).toBe("rain");
    expect(getWorldWeather(1320).kind).toBe("fog");
  });

  it("wraps the daily weather cycle and safely handles invalid time", () => {
    expect(getWorldWeather(-1)).toEqual(getWorldWeather(1439));
    expect(getWorldWeather(1440)).toEqual(getWorldWeather(0));
    expect(getWorldWeather(Number.NaN)).toEqual(getWorldWeather(480));
  });

  it("makes gathering more attractive and dangerous activities less attractive in rain", () => {
    expect(getWeatherActivityModifier("gather", "rain")).toBeGreaterThan(0);
    expect(getWeatherActivityModifier("hunt", "rain")).toBeLessThan(0);
    expect(getWeatherActivityModifier("explore", "rain")).toBeLessThan(0);
  });

  it("encourages safer choices in fog and leaves clear-weather decisions unchanged", () => {
    expect(getWeatherActivityModifier("rest", "fog")).toBeGreaterThan(0);
    expect(getWeatherActivityModifier("return", "fog")).toBeGreaterThan(0);
    expect(getWeatherActivityModifier("explore", "fog")).toBeLessThan(0);
    expect(getWeatherActivityModifier("hunt", "clear")).toBe(0);
    expect(getWeatherActivityModifier("explore", "cloudy")).toBe(0);
  });
});
