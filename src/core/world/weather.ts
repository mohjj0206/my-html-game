export type WeatherKind = "clear" | "cloudy" | "rain" | "fog";
export interface WorldWeather {
  kind: WeatherKind;
  label: string;
  tint: number;
  alpha: number;
  rain: boolean;
}

const WEATHER_CYCLE: Array<{ until: number; kind: WeatherKind }> = [
  { until: 300, kind: "fog" },
  { until: 600, kind: "clear" },
  { until: 720, kind: "cloudy" },
  { until: 900, kind: "rain" },
  { until: 1080, kind: "cloudy" },
  { until: 1260, kind: "clear" },
  { until: 1440, kind: "fog" }
];

const WEATHER_PRESENTATION: Record<WeatherKind, Omit<WorldWeather, "kind">> = {
  clear: { label: "晴朗", tint: 0xf1d9a4, alpha: 0.018, rain: false },
  cloudy: { label: "多雲", tint: 0x77899a, alpha: 0.075, rain: false },
  rain: { label: "降雨", tint: 0x526d83, alpha: 0.13, rain: true },
  fog: { label: "薄霧", tint: 0x9aa9a5, alpha: 0.16, rain: false }
};

/** A deterministic prototype weather cycle driven by the shared world clock. */
export function getWorldWeather(worldMinute: number): WorldWeather {
  const minute = ((Math.floor(Number.isFinite(worldMinute) ? worldMinute : 480) % 1440) + 1440) % 1440;
  const kind = WEATHER_CYCLE.find(frame => minute < frame.until)?.kind ?? "fog";
  return { kind, ...WEATHER_PRESENTATION[kind] };
}

/** Utility-AI score modifier; positive values make an activity more attractive. */
export function getWeatherActivityModifier(activity: string, weather: WeatherKind): number {
  if (weather === "rain") {
    if (activity === "gather") return 14;
    if (activity === "hunt") return -16;
    if (activity === "explore") return -8;
    if (activity === "rest") return 4;
  }
  if (weather === "fog") {
    if (activity === "rest") return 8;
    if (activity === "return") return 8;
    if (activity === "hunt") return -8;
    if (activity === "explore") return -12;
  }
  if (weather === "cloudy" && activity === "explore") return 2;
  return 0;
}
