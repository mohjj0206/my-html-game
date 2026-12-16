import type { Character } from "../character/character";
import type { MonsterState } from "../combat/monsters";

export interface ProgressionResult {
  character: Character;
  levelsGained: number;
}

export function grantExperience(character: Character, amount: number): ProgressionResult {
  let next = { ...character };
  next.xp += Math.max(0, Math.floor(amount));
  let levelsGained = 0;
  while (next.xp >= next.xpToNext) {
    next.xp -= next.xpToNext;
    next.level += 1;
    levelsGained += 1;
    next.xpToNext = next.level * 100;
    next.maxHp += 12;
    next.maxMp += 6;
    next.attack += 2;
    next.defense += 1;
    next.magic += 2;
    next.hp = next.maxHp;
    next.mp = next.maxMp;
  }
  return { character: next, levelsGained };
}

export function rollLoot(monster: MonsterState, random: () => number = Math.random): { gold: number; item: string | null } {
  const span = monster.goldMax - monster.goldMin + 1;
  const gold = monster.goldMin + Math.min(span - 1, Math.floor(Math.max(0, Math.min(0.999999, random())) * span));
  const item = random() < 0.28 ? (monster.id === "wolf" ? "野狼毛皮" : "黏液核心") : null;
  return { gold, item };
}
