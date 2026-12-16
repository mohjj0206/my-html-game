import type { Character } from "../character/character";
import { createCharacter } from "../character/character";
import { createQuestJournal, type QuestJournal } from "../quests/quests";
import { createAiWorld, isValidAiWorld, type AiWorldState } from "../ai/agents";
import { isValidPlayerParty, type PlayerPartyState } from "../ai/playerParty";
import { initializeCompanionResources } from "../ai/companionCombat";

export const SAVE_VERSION = 5;
export interface PlayerLocation { zone: "village" | "forest"; tile: { col: number; row: number }; }
export interface GameSave {
  version: typeof SAVE_VERSION;
  savedAt: number;
  character: Character;
  quests: QuestJournal;
  aiWorld: AiWorldState;
  playerParty: PlayerPartyState | null;
  playerLocation: PlayerLocation;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function isValidPlayerLocation(value: unknown): value is PlayerLocation {
  if (!isRecord(value) || !["village", "forest"].includes(String(value.zone)) || !isRecord(value.tile)) return false;
  return Number.isInteger(value.tile.col) && Number(value.tile.col) >= 0 && Number(value.tile.col) <= 100 &&
    Number.isInteger(value.tile.row) && Number(value.tile.row) >= 0 && Number(value.tile.row) <= 100;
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
export function createGameSave(character:Character,quests:QuestJournal,savedAt=Date.now(),aiWorld:AiWorldState=createAiWorld(savedAt),playerParty:PlayerPartyState|null=null,playerLocation:PlayerLocation={zone:"village",tile:{col:10,row:8}}):GameSave {
  return {version:SAVE_VERSION,savedAt,character:{...character,inventory:[...character.inventory],equipment:{...character.equipment}},
    quests:{forestPatrol:{...quests.forestPatrol}},aiWorld:{...aiWorld,agents:aiWorld.agents.map(a=>({...a,tile:{...a.tile},preferred:[...a.preferred],adventureLoot:[...(a.adventureLoot??[])],memories:[...(a.memories??[])],relationships:{...(a.relationships??{})}}))},playerParty:playerParty?{...playerParty,memberIds:[...playerParty.memberIds]}:null,playerLocation:{zone:playerLocation.zone,tile:{...playerLocation.tile}}};
}
export function parseGameSave(serialized:string):GameSave|null {
  try{
    const value:unknown=JSON.parse(serialized);
    if(!isRecord(value)||![1,2,3,4,SAVE_VERSION].includes(Number(value.version))||typeof value.savedAt!=="number"||
      !Number.isFinite(value.savedAt)||!isCharacter(value.character)||!isQuestJournal(value.quests))return null;
    const aiWorld=value.version===1?createAiWorld(value.savedAt):value.aiWorld;
    if(!isValidAiWorld(aiWorld))return null;
    const rawParty=Number(value.version)>=3?value.playerParty:null;
    const playerParty=rawParty&&typeof rawParty==="object"&&"memberId" in rawParty&&!Array.isArray((rawParty as {memberIds?:unknown}).memberIds)
      ?{...(rawParty as PlayerPartyState),memberIds:[(rawParty as PlayerPartyState).memberId]}:rawParty;
    if(playerParty!==null&&!isValidPlayerParty(playerParty,aiWorld))return null;
    const memberIds=playerParty?.memberIds??[];
    const normalizedWorld=memberIds.length?{...aiWorld,agents:aiWorld.agents.map(agent=>memberIds.includes(agent.id)?initializeCompanionResources(agent):agent)}:aiWorld;
    const playerLocation=isValidPlayerLocation(value.playerLocation)?value.playerLocation:{zone:"village" as const,tile:{col:10,row:8}};
    return createGameSave(value.character,value.quests,value.savedAt,normalizedWorld,playerParty,playerLocation);
  }catch{return null;}
}
export function createNewGameState():{character:Character;quests:QuestJournal}{
  return {character:createCharacter("warrior"),quests:createQuestJournal()};
}
