import type { Character } from "../character/character";
import type { MonsterState } from "./monsters";

export type SkillId = "power-strike" | "fireball" | "aimed-shot";

export interface CombatResult {
  character: Character;
  monster: MonsterState;
  damage: number;
  message: string;
  defeated: boolean;
}

const SKILLS: Record<SkillId, { mpCost: number; power: number; label: string }> = {
  "power-strike": { mpCost: 12, power: 1.9, label: "重擊" },
  fireball: { mpCost: 18, power: 2.15, label: "火球術" },
  "aimed-shot": { mpCost: 14, power: 1.8, label: "精準射擊" }
};

export function skillForClass(classId: Character["classId"]): SkillId {
  if (classId === "mage") return "fireball";
  if (classId === "ranger") return "aimed-shot";
  return "power-strike";
}

export function skillLabel(skillId: SkillId): string {
  return SKILLS[skillId].label;
}

export function calculateDamage(power: number, defense: number, multiplier = 1): number {
  return Math.max(1, Math.floor(power * multiplier - defense));
}

export function playerAttack(character: Character, monster: MonsterState, skillId?: SkillId): CombatResult {
  const skill = skillId ? SKILLS[skillId] : null;
  if (skill && character.mp < skill.mpCost) {
    return { character, monster, damage: 0, message: "魔力不足，無法施放技能。", defeated: false };
  }
  const nextCharacter = skill ? { ...character, mp: character.mp - skill.mpCost } : character;
  const damage = calculateDamage(
    skill ? character.magic + character.attack * 0.35 : character.attack,
    monster.defense,
    skill?.power ?? 1
  );
  const nextMonster = { ...monster, hp: Math.max(0, monster.hp - damage) };
  return {
    character: nextCharacter,
    monster: nextMonster,
    damage,
    message: skill ? `你施展「${skill.label}」，造成 ${damage} 點傷害。` : `你發動普通攻擊，造成 ${damage} 點傷害。`,
    defeated: nextMonster.hp === 0
  };
}

export function monsterAttack(character: Character, monster: MonsterState): { character: Character; damage: number; message: string } {
  const damage = calculateDamage(monster.attack, character.defense);
  const nextCharacter = { ...character, hp: Math.max(0, character.hp - damage) };
  return {
    character: nextCharacter,
    damage,
    message: `${monster.name}反擊，造成 ${damage} 點傷害。`
  };
}
