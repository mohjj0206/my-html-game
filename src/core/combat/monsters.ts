export type MonsterId = "slime" | "wolf";

export interface MonsterDefinition {
  id: MonsterId;
  name: string;
  maxHp: number;
  attack: number;
  defense: number;
  xpReward: number;
  goldMin: number;
  goldMax: number;
  color: number;
}

export interface MonsterState extends MonsterDefinition {
  hp: number;
  elite?: boolean;
}

export const MONSTERS: Record<MonsterId, MonsterDefinition> = {
  slime: { id: "slime", name: "森林史萊姆", maxHp: 48, attack: 8, defense: 2, xpReward: 35, goldMin: 3, goldMax: 7, color: 0x83bd79 },
  wolf: { id: "wolf", name: "幽林野狼", maxHp: 76, attack: 13, defense: 4, xpReward: 55, goldMin: 5, goldMax: 11, color: 0x9a9a91 }
};

export function createMonster(id: MonsterId): MonsterState {
  return { ...MONSTERS[id], hp: MONSTERS[id].maxHp };
}
