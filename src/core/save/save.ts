import type { Character } from "../character/character";
import { createCharacter } from "../character/character";
import { createQuestJournal, type QuestJournal } from "../quests/quests";
import { createAiWorld, isValidAiWorld, type AiWorldState } from "../ai/agents";
import { isValidPlayerParty, type PlayerPartyState } from "../ai/playerParty";
import { initializeCompanionResources } from "../ai/companionCombat";
import type { PlayerPartyState as PartySaveState } from "../ai/playerParty";

export const SAVE_VERSION = 4;
export interface GameSave {
  version: typeof SAVE_VERSION;
  savedAt: number;
  character: Character;
  quests: QuestJournal;
  aiWorld: AiWorldState;
  playerParty: PlayerPartyState | null;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isCharacter(value: unknown): value is Character {
  if (!isRecord(value)) return false;
  const numeric = ["level","xp","xpToNext","hp","maxHp","mp","maxMp","attack","defense","magic","gold"];
  if (typeof value.name !== "string" || !["warrior","mage","ranger"].includes(String(value.classId))) return false;
  if (!numeric.every(key => typeof value[key] === "number" && Number.isFinite(value[key]))) return false;
  const stat=(key:string)=>value[key] as number;
  if(!Number.isInteger(stat("level"))||stat("level")<1||stat("xp")<0||stat("xpToNext")<=0||stat("maxHp")<=0||
    stat("hp")<0||stat("hp")>stat("maxHp")||stat("maxMp")<0||stat("mp")<0||stat("mp")>stat("maxMp")||
    stat("gold")<0||stat("attack")<0||stat("defense")<0||stat("magic")<0)return false;
  if(!Array.isArray(value.inventory)||!value.inventory.every(item=>typeof item==="string")||!isRecord(value.equipment))return false;
  return (value.equipment.weapon===null||typeof value.equipment.weapon==="string")&&
    (value.equipment.armor===null||typeof value.equipment.armor==="string");
}
function isQuestJournal(value:unknown):value is QuestJournal {
  if(!isRecord(value)||!isRecord(value.forestPatrol))return false;
  const quest=value.forestPatrol;
  return ["available","active","completed"].includes(String(quest.status))&&typeof quest.defeats==="number"&&
    Number.isInteger(quest.defeats)&&quest.defeats>=0&&quest.defeats<=3&&
    (quest.status!=="completed"||quest.defeats===3)&&(quest.status!=="available"||quest.defeats===0);
}
export function createGameSave(character:Character,quests:QuestJournal,savedAt=Date.now(),aiWorld:AiWorldState=createAiWorld(savedAt),playerParty:PlayerPartyState|null=null):GameSave {
  return {version:SAVE_VERSION,savedAt,character:{...character,inventory:[...character.inventory],equipment:{...character.equipment}},
    quests:{forestPatrol:{...quests.forestPatrol}},aiWorld:{...aiWorld,agents:aiWorld.agents.map(a=>({...a,tile:{...a.tile},preferred:[...a.preferred],adventureLoot:[...(a.adventureLoot??[])],memories:[...(a.memories??[])],relationships:{...(a.relationships??{})}}))},playerParty:playerParty?{...playerParty}:null};
}
export function parseGameSave(serialized:string):GameSave|null {
  try{
    const value:unknown=JSON.parse(serialized);
    if(!isRecord(value)||![1,2,SAVE_VERSION].includes(Number(value.version))||typeof value.savedAt!=="number"||
      !Number.isFinite(value.savedAt)||!isCharacter(value.character)||!isQuestJournal(value.quests))return null;
    const aiWorld=value.version===1?createAiWorld(value.savedAt):value.aiWorld;
    if(!isValidAiWorld(aiWorld))return null;
    const rawParty=Number(value.version)>=3?value.playerParty:null;
    const playerParty=rawParty&&typeof rawParty==="object"&&"memberId" in rawParty&&!Array.isArray((rawParty as {memberIds?:unknown}).memberIds)
      ?{...(rawParty as PartySaveState),memberIds:[(rawParty as PlayerPartyState).memberId]}:rawParty;
    if(playerParty!==null&&!isValidPlayerParty(playerParty,aiWorld))return null;
    const memberIds=playerParty?.memberIds??[];
    const normalizedWorld=memberIds.length?{...aiWorld,agents:aiWorld.agents.map(agent=>memberIds.includes(agent.id)?initializeCompanionResources(agent):agent)}:aiWorld;
    return createGameSave(value.character,value.quests,value.savedAt,normalizedWorld,playerParty);
  }catch{return null;}
}
export function createNewGameState():{character:Character;quests:QuestJournal}{
  return {character:createCharacter("warrior"),quests:createQuestJournal()};
}
