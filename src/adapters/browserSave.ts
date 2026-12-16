import type { Character } from "../core/character/character";
import type { QuestJournal } from "../core/quests/quests";
import type { AiWorldState } from "../core/ai/agents";
import type { PlayerPartyState } from "../core/ai/playerParty";
import type { PlayerLocation } from "../core/save/save";
import { createAiWorld } from "../core/ai/agents";
import { createGameSave, parseGameSave } from "../core/save/save";
const SAVE_KEY="chronicles-of-the-living-realm.save.v2";
const LEGACY_KEY="chronicles-of-the-living-realm.save.v1";
export function loadBrowserSave():ReturnType<typeof parseGameSave>{
  try{
    if(typeof window==="undefined")return null;
    const serialized=window.localStorage.getItem(SAVE_KEY)??window.localStorage.getItem(LEGACY_KEY);
    return serialized?parseGameSave(serialized):null;
  }catch{return null;}
}
export function saveBrowserGame(character:Character,quests:QuestJournal,aiWorld?:AiWorldState,playerParty?:PlayerPartyState|null,playerLocation?:PlayerLocation):boolean{
  try{
    if(typeof window==="undefined")return false;
    const previous=loadBrowserSave();
    const world=aiWorld??previous?.aiWorld??createAiWorld();
    const location=playerLocation??previous?.playerLocation??{zone:"village" as const,tile:{col:10,row:8}};
    window.localStorage.setItem(SAVE_KEY,JSON.stringify(createGameSave(character,quests,Date.now(),world,playerParty===undefined?previous?.playerParty??null:playerParty,location)));
    return true;
  }catch{return false;}
}
export function clearBrowserSave():boolean{
  try{if(typeof window==="undefined")return false;window.localStorage.removeItem(SAVE_KEY);window.localStorage.removeItem(LEGACY_KEY);return true;}
  catch{return false;}
}
