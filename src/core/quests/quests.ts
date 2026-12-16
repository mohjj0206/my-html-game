import type { Character } from "../character/character";
import { grantExperience } from "../progression/progression";

export type QuestStatus = "available" | "active" | "completed";
export interface QuestJournal {
  forestPatrol: { status: QuestStatus; defeats: number };
}
export interface QuestReward {
  character: Character;
  journal: QuestJournal;
  completedNow: boolean;
  message: string;
}

export const FOREST_PATROL_QUEST = {
  id: "forestPatrol",
  title: "森林邊境清剿",
  giver: "莉亞",
  description: "幽暗森林的怪物逐漸靠近村莊。擊敗 3 隻森林怪物，讓村民能安心採集藥草。",
  targetDefeats: 3,
  xpReward: 60,
  goldReward: 30
} as const;

export function createQuestJournal(): QuestJournal {
  return { forestPatrol: { status: "available", defeats: 0 } };
}

export function acceptForestPatrol(journal: QuestJournal): QuestJournal {
  if (journal.forestPatrol.status !== "available") return journal;
  return { ...journal, forestPatrol: { status: "active", defeats: 0 } };
}

export function recordForestMonsterDefeat(character: Character, journal: QuestJournal): QuestReward {
  const progress = journal.forestPatrol;
  if (progress.status !== "active") {
    return { character, journal, completedNow: false, message: "" };
  }
  const defeats = Math.min(FOREST_PATROL_QUEST.targetDefeats, progress.defeats + 1);
  if (defeats < FOREST_PATROL_QUEST.targetDefeats) {
    return {
      character,
      journal: { ...journal, forestPatrol: { status: "active", defeats } },
      completedNow: false,
      message: `森林清剿進度：${defeats}/${FOREST_PATROL_QUEST.targetDefeats}。`
    };
  }
  const reward = grantExperience(character, FOREST_PATROL_QUEST.xpReward);
  return {
    character: { ...reward.character, gold: reward.character.gold + FOREST_PATROL_QUEST.goldReward },
    journal: { ...journal, forestPatrol: { status: "completed", defeats } },
    completedNow: true,
    message: `委託完成！獲得 ${FOREST_PATROL_QUEST.xpReward} EXP 與 ${FOREST_PATROL_QUEST.goldReward} 金幣。`
  };
}

export function questStatusText(journal: QuestJournal): string {
  const quest = journal.forestPatrol;
  if (quest.status === "available") return "尚未接取：與莉亞交談，接受森林清剿委託。";
  if (quest.status === "completed") return "已完成：森林邊境清剿。獎勵已領取。";
  return `進行中：森林邊境清剿（擊敗怪物 ${quest.defeats}/${FOREST_PATROL_QUEST.targetDefeats}）。`;
}
