import type { Agent } from "./agents";
import { createCharacter } from "../character/character";
import { playerAttack, monsterAttack, skillForClass } from "../combat/combat";
import { createMonster, type MonsterId } from "../combat/monsters";
import { grantExperience, rollLoot } from "../progression/progression";

export interface AgentHuntResult {
  agent: Agent;
  won: boolean;
  rounds: number;
  monster: string;
  hpRemaining: number;
  xp: number;
  gold: number;
  item: string | null;
  summary: string;
}

function seeded(seed: string): () => number {
  let value = 2166136261;
  for (const char of seed) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resolves an AI hunt with the same authoritative combat, XP and loot rules as the player. */
export function resolveAgentHunt(agent: Agent, monsterId: MonsterId, encounterId: string): AgentHuntResult {
  const base = createCharacter(agent.classId, agent.name);
  const level = agent.adventureLevel ?? 1;
  let character = {
    ...base,
    level,
    xp: (agent.adventureXp ?? 0) % (level * 100),
    xpToNext: 100,
    hp: Math.max(1, Math.floor(base.maxHp * (0.55 + agent.stamina / 220))),
    mp: Math.floor(base.maxMp * 0.7),
    attack: base.attack + (level - 1) * 2,
    defense: base.defense + Math.floor((level - 1) / 2),
    magic: base.magic + (level - 1) * 2
  };
  let monster = createMonster(monsterId);
  let rounds = 0;
  while (character.hp > 0 && monster.hp > 0 && rounds < 12) {
    rounds += 1;
    const useSkill = character.mp >= (agent.classId === "mage" ? 18 : agent.classId === "ranger" ? 14 : 12) && rounds % 2 === 1;
    const attack = playerAttack(character, monster, useSkill ? skillForClass(agent.classId) : undefined);
    character = attack.character;
    monster = attack.monster;
    if (monster.hp > 0) character = monsterAttack(character, monster).character;
  }
  const won = monster.hp <= 0;
  const rng = seeded(`${encounterId}:${agent.id}`);
  const loot = won ? rollLoot(monster, rng) : { gold: 0, item: null };
  const xp = won ? monster.xpReward : 0;
  const progression = won ? grantExperience(character, xp) : null;
  const nextAgent: Agent = {
    ...agent,
    stamina: Math.max(0, agent.stamina - (won ? 14 : 22)),
    morale: Math.max(0, Math.min(100, agent.morale + (won ? 5 : -8))),
    supplies: Math.max(0, agent.supplies - 1),
    completedHunts: agent.completedHunts + (won ? 1 : 0),
    adventureWins: (agent.adventureWins ?? 0) + (won ? 1 : 0),
    adventureLevel: progression?.character.level ?? level,
    adventureXp: (agent.adventureXp ?? 0) + xp,
    adventureGold: (agent.adventureGold ?? 0) + loot.gold,
    adventureLoot: loot.item ? [...(agent.adventureLoot ?? []), loot.item].slice(-20) : [...(agent.adventureLoot ?? [])]
  };
  return {
    agent: nextAgent, won, rounds, monster: monster.name, hpRemaining: character.hp,
    xp, gold: loot.gold, item: loot.item,
    summary: won
      ? `${agent.name} 擊敗${monster.name}，獲得 ${xp} EXP、${loot.gold} 金幣${loot.item ? `與「${loot.item}」` : ""}。`
      : `${agent.name} 在與${monster.name}的戰鬥中撤退，正在恢復體力。`
  };
}

/** Forms stable two-person hunting parties from agents currently assigned to forest hunts. */
export function assignHuntingParties(agents: readonly Agent[]): Agent[] {
  const hunters = agents.filter(agent => agent.zone === "forest" && agent.activity === "hunt")
    .slice().sort((a, b) => a.id.localeCompare(b.id));
  const partyById = new Map<string, string | null>();
  for (let index = 0; index < hunters.length; index += 2) {
    const pair = hunters.slice(index, index + 2);
    const partyId = pair.length === 2 ? `hunt-${pair[0].id}-${pair[1].id}` : null;
    for (const agent of pair) partyById.set(agent.id, partyId);
  }
  return agents.map(agent => ({ ...agent, partyId: partyById.get(agent.id) ?? null }));
}
