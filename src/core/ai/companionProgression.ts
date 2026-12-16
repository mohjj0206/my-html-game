import type { Agent } from "./agents";
import { createCharacter } from "../character/character";
import { grantExperience } from "../progression/progression";
import { companionMaxHp, companionMaxMp } from "./companionCombat";

export interface CompanionProgressionResult {
  agent: Agent;
  xpGained: number;
  levelsGained: number;
}

/** Uses the same class growth rules as player progression while retaining cumulative AI XP. */
export function awardCompanionExperience(source: Agent, amount: number): CompanionProgressionResult {
  const xpGained = Math.max(0, Math.floor(amount));
  if (xpGained === 0) return { agent: source, xpGained: 0, levelsGained: 0 };
  const level = Math.max(1, Math.floor(source.adventureLevel ?? 1));
  const totalXp = Math.max(0, Math.floor(source.adventureXp ?? 0)) + xpGained;
  const base = createCharacter(source.classId, source.name);
  const progression = grantExperience({
    ...base,
    level,
    xp: Math.max(0, Math.floor(source.adventureXp ?? 0)) % (level * 100),
    xpToNext: 100
  }, xpGained);
  const next: Agent = {
    ...source,
    adventureLevel: progression.character.level,
    adventureXp: totalXp,
    ...(progression.levelsGained > 0 ? {
      companionHp: companionMaxHp({ ...source, adventureLevel: progression.character.level }),
      companionMp: companionMaxMp({ ...source, adventureLevel: progression.character.level })
    } : {})
  };
  return { agent: next, xpGained, levelsGained: progression.levelsGained };
}

/** Splits one encounter reward deterministically across the listed party members exactly once. */
export function awardPartyExperience(
  agents: readonly Agent[],
  memberIds: readonly string[],
  amount: number
): { agents: Agent[]; shares: Record<string, number>; levelUps: string[] } {
  const ids = [...new Set(memberIds)].filter(id => agents.some(agent => agent.id === id));
  const total = Math.max(0, Math.floor(amount));
  if (!ids.length || total === 0) return { agents: agents.map(agent => ({ ...agent })), shares: {}, levelUps: [] };
  const baseShare = Math.floor(total / ids.length);
  const remainder = total % ids.length;
  const shares: Record<string, number> = {};
  ids.forEach((id, index) => { shares[id] = baseShare + (index < remainder ? 1 : 0); });
  const levelUps: string[] = [];
  const updated = agents.map(agent => {
    const share = shares[agent.id] ?? 0;
    if (!share) return { ...agent };
    const result = awardCompanionExperience(agent, share);
    if (result.levelsGained > 0) levelUps.push(agent.name + " 升至 Lv." + result.agent.adventureLevel);
    return result.agent;
  });
  return { agents: updated, shares, levelUps };
}
