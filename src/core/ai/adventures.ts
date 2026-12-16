import type { Agent } from "./agents";
import { createCharacter } from "../character/character";
import { simulatePartyCombat } from "./tactics";
import { playerAttack, monsterAttack, skillForClass } from "../combat/combat";
import { createMonster, type MonsterId } from "../combat/monsters";
import { grantExperience, rollLoot } from "../progression/progression";
import { canJoinCompanionHunt, companionMaxHp, companionMaxMp } from "./companionCombat";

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
  const remaining = agents.filter(agent => agent.zone === "forest" && agent.activity === "hunt" && canJoinCompanionHunt(agent))
    .slice().sort((a, b) => a.id.localeCompare(b.id));
  const partyById = new Map<string, string | null>(remaining.map(agent => [agent.id, null]));
  while (remaining.length >= 2) {
    const candidates: { first: Agent; second: Agent; affinity: number }[] = [];
    for (let i = 0; i < remaining.length; i += 1) {
      for (let j = i + 1; j < remaining.length; j += 1) {
        const first = remaining[i], second = remaining[j];
        const affinity = (first.relationships?.[second.id] ?? 0) + (second.relationships?.[first.id] ?? 0);
        if (first.stamina < 20 || second.stamina < 20 || affinity <= -40) continue;
        candidates.push({ first, second, affinity });
      }
    }
    if (candidates.length === 0) break;
    candidates.sort((a, b) => b.affinity - a.affinity ||
      a.first.id.localeCompare(b.first.id) || a.second.id.localeCompare(b.second.id));
    const pair = candidates[0];
    const partyId = `hunt-${pair.first.id}-${pair.second.id}`;
    partyById.set(pair.first.id, partyId);
    partyById.set(pair.second.id, partyId);
    remaining.splice(remaining.indexOf(pair.second), 1);
    remaining.splice(remaining.indexOf(pair.first), 1);
  }
  return agents.map(agent => ({ ...agent, partyId: partyById.get(agent.id) ?? null }));
}


/** Resolves one shared encounter for a paired hunt and splits guaranteed rewards exactly once. */
export function resolvePartyHunt(first:Agent,second:Agent,monsterId:MonsterId,encounterId:string):[Agent,Agent] {
 const ordered=[first,second].sort((a,b)=>a.id.localeCompare(b.id)) as [Agent,Agent];
 const battle=simulatePartyCombat(ordered,monsterId);
 const loot=battle.won?rollLoot(createMonster(monsterId),seeded(encounterId+":party-loot")):{gold:0,item:null};
 const shares=[Math.ceil(loot.gold/2),Math.floor(loot.gold/2)];
 const updated=battle.members.map((member,index):Agent=>{
  const progression=battle.won?grantExperience(member.character,battle.xp):null;
  const teammate=ordered[1-index];
  const bond=(member.agent.relationships?.[teammate.id]??0)+(battle.won?4:-2);
  const memory=`第${encounterId}次共同狩獵：與${teammate.name}${battle.won?"並肩獲勝，默契提升。":"一同撤退，記住這次挫折。"}`;
  const hasCompanionResources=member.agent.companionHp!==undefined||member.agent.companionMp!==undefined;
  const companionHp=hasCompanionResources?Math.max(0,Math.min(companionMaxHp(member.agent),Math.round(member.character.hp/member.character.maxHp*companionMaxHp(member.agent)))):undefined;
  const companionMp=hasCompanionResources?Math.max(0,Math.min(companionMaxMp(member.agent),Math.round(member.character.mp/member.character.maxMp*companionMaxMp(member.agent)))):undefined;
  const downed=companionHp===0;
  const encounterMinute=Number(encounterId.split(":")[0]);
  return {...member.agent,activity:hasCompanionResources?"rest":member.agent.activity,state:hasCompanionResources?"resting":member.agent.state,partyId:null,lastActionAt:hasCompanionResources&&Number.isFinite(encounterMinute)?encounterMinute:member.agent.lastActionAt,stamina:Math.max(0,member.agent.stamina-(battle.won?14:22)),morale:Math.max(0,Math.min(100,member.agent.morale+(battle.won?5:-8))),supplies:Math.max(0,member.agent.supplies-1),completedHunts:member.agent.completedHunts+(battle.won?1:0),adventureWins:(member.agent.adventureWins??0)+(battle.won?1:0),adventureLevel:progression?.character.level??member.character.level,adventureXp:(member.agent.adventureXp??0)+battle.xp,adventureGold:(member.agent.adventureGold??0)+shares[index],adventureLoot:index===0&&loot.item?[...(member.agent.adventureLoot??[]),loot.item].slice(-20):[...(member.agent.adventureLoot??[])],relationships:{...(member.agent.relationships??{}),[teammate.id]:Math.max(-100,Math.min(100,bond))},memories:[...(member.agent.memories??[]),memory,...(downed?["共同狩獵中體力耗盡，陷入昏迷，等待 30 分鐘休整。"]:[])].slice(-12),lastHuntSummary:ordered[0].name+"與"+ordered[1].name+(battle.won?"以職業分工擊敗":"遭")+battle.monsterName+(battle.won?"，各得 "+battle.xp+" EXP。":"擊退，隊伍撤退整補。"),lastHuntWon:battle.won,lastHuntEvents:battle.events.slice(-20),...(hasCompanionResources?{companionHp,companionMp,...(downed?{companionDownUntilMinute:((Number.isFinite(encounterMinute)?encounterMinute:0)+30)%1440}:{})}:{})};
 });
 return first.id===ordered[0].id?[updated[0],updated[1]]:[updated[1],updated[0]];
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
    if ((a.companionHp !== undefined && a.companionHp <= 0) || (b.companionHp !== undefined && b.companionHp <= 0)) continue;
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
