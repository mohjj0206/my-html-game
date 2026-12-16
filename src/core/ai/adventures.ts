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
    hp: Math.max(1, Math.floor(base.maxHp * (0.01 + agent.stamina / 110))),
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


/** Resolves one shared encounter for a paired hunt and splits guaranteed rewards exactly once. */
export function resolvePartyHunt(first: Agent, second: Agent, monsterId: MonsterId, encounterId: string): [Agent, Agent] {
  const [leader, partner] = [first, second].sort((a, b) => a.id.localeCompare(b.id));
  const result = resolveAgentHunt(leader, monsterId, encounterId);
  const partnerBase = createCharacter(partner.classId, partner.name);
  const partnerLevel = partner.adventureLevel ?? 1;
  const partnerProgress = result.won ? grantExperience({
    ...partnerBase, level: partnerLevel,
    xp: (partner.adventureXp ?? 0) % (partnerLevel * 100),
    xpToNext: partnerLevel * 100
  }, result.xp) : null;
  const leaderGold = Math.ceil(result.gold / 2);
  const partnerGold = result.gold - leaderGold;
  const summary = result.won
    ? `${leader.name}與${partner.name}合作擊敗${result.monster}，隊伍取得 ${result.xp} EXP、${result.gold} 金幣。`
    : `${leader.name}與${partner.name}未能擊敗${result.monster}，隊伍撤退。`;
  const leaderAgent: Agent = { ...result.agent, adventureGold: (leader.adventureGold ?? 0) + leaderGold, lastHuntSummary: summary, lastHuntWon: result.won };
  const partnerAgent: Agent = {
    ...partner,
    stamina: Math.max(0, partner.stamina - (result.won ? 14 : 22)),
    morale: Math.max(0, Math.min(100, partner.morale + (result.won ? 5 : -8))),
    supplies: Math.max(0, partner.supplies - 1),
    completedHunts: partner.completedHunts + (result.won ? 1 : 0),
    adventureWins: (partner.adventureWins ?? 0) + (result.won ? 1 : 0),
    adventureLevel: partnerProgress?.character.level ?? partnerLevel,
    adventureXp: (partner.adventureXp ?? 0) + result.xp,
    adventureGold: (partner.adventureGold ?? 0) + partnerGold,
    lastHuntSummary: summary,
    lastHuntWon: result.won
  };
  return first.id === leader.id ? [leaderAgent, partnerAgent] : [partnerAgent, leaderAgent];
}

/** Applies a paired encounter only when both hunters are adjacent and their cooldowns have elapsed. */
export function resolveReadyPartyHunts(agents: readonly Agent[], minute: number): Agent[] {
  const next = agents.map(agent => ({ ...agent }));
  const parties = new Map<string, number[]>();
  next.forEach((agent, index) => {
    if (!agent.partyId || agent.zone !== "forest" || agent.activity !== "hunt") return;
    const members = parties.get(agent.partyId) ?? [];
    members.push(index);
    parties.set(agent.partyId, members);
  });
  for (const [partyId, members] of parties) {
    if (members.length !== 2) continue;
    const [aIndex, bIndex] = members;
    const a = next[aIndex], b = next[bIndex];
    const elapsedA = a.lastHuntMinute === undefined ? 45 : (minute - a.lastHuntMinute + 1440) % 1440;
    const elapsedB = b.lastHuntMinute === undefined ? 45 : (minute - b.lastHuntMinute + 1440) % 1440;
    const distance = Math.abs(a.tile.col - b.tile.col) + Math.abs(a.tile.row - b.tile.row);
    if (elapsedA < 45 || elapsedB < 45 || distance > 1) continue;
    const [updatedA, updatedB] = resolvePartyHunt(a, b, (a.completedHunts + b.completedHunts) % 3 === 2 ? "wolf" : "slime", `${minute}:${partyId}`);
    next[aIndex] = { ...updatedA, lastHuntMinute: minute };
    next[bIndex] = { ...updatedB, lastHuntMinute: minute };
  }
  return next;
}
