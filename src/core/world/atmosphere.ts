export type AtmospherePhase = "night" | "dawn" | "day" | "dusk";
export interface WorldAtmosphere { phase: AtmospherePhase; color: number; alpha: number; }
interface Keyframe { minute: number; color: number; alpha: number; }
const KEYFRAMES: Keyframe[] = [
  { minute: 0, color: 0x24365f, alpha: 0.28 },
  { minute: 300, color: 0x24365f, alpha: 0.28 },
  { minute: 360, color: 0xc47b50, alpha: 0.17 },
  { minute: 420, color: 0xe8c99a, alpha: 0.055 },
  { minute: 480, color: 0xf1dfba, alpha: 0.015 },
  { minute: 1020, color: 0xf1dfba, alpha: 0.015 },
  { minute: 1140, color: 0xd47a4a, alpha: 0.17 },
  { minute: 1200, color: 0x563e5d, alpha: 0.23 },
  { minute: 1260, color: 0x24365f, alpha: 0.28 },
  { minute: 1440, color: 0x24365f, alpha: 0.28 }
];
const channel = (color: number, shift: number): number => (color >> shift) & 0xff;
const mixColor = (a: number, b: number, t: number): number =>
  (Math.round(channel(a, 16) + (channel(b, 16) - channel(a, 16)) * t) << 16) |
  (Math.round(channel(a, 8) + (channel(b, 8) - channel(a, 8)) * t) << 8) |
  Math.round(channel(a, 0) + (channel(b, 0) - channel(a, 0)) * t);

/** Deterministic ambient tint driven by the persistent in-game clock. */
export function getWorldAtmosphere(worldMinute: number): WorldAtmosphere {
  const minute = ((Math.floor(Number.isFinite(worldMinute) ? worldMinute : 480) % 1440) + 1440) % 1440;
  let phase: AtmospherePhase = "night";
  if (minute >= 300 && minute < 420) phase = "dawn";
  else if (minute >= 420 && minute < 1020) phase = "day";
  else if (minute >= 1020 && minute < 1260) phase = "dusk";
  let left = KEYFRAMES[0];
  let right = KEYFRAMES[KEYFRAMES.length - 1];
  for (let index = 0; index < KEYFRAMES.length - 1; index += 1) {
    if (minute >= KEYFRAMES[index].minute && minute <= KEYFRAMES[index + 1].minute) {
      left = KEYFRAMES[index]; right = KEYFRAMES[index + 1]; break;
    }
  }
  const span = right.minute - left.minute;
  const progress = span === 0 ? 0 : (minute - left.minute) / span;
  return { phase, color: mixColor(left.color, right.color, progress), alpha: left.alpha + (right.alpha - left.alpha) * progress };
}
