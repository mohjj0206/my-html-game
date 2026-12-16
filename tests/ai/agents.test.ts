import {describe,expect,it} from "vitest";
import {AI_AGENT_DEFINITIONS,chooseAgentActivity,createAiWorld,isValidAiWorld,settleAiOffline,stepAiWorld} from "../../src/core/ai/agents";
import {createCharacter} from "../../src/core/character/character";
import {createQuestJournal} from "../../src/core/quests/quests";
import {createGameSave,parseGameSave,SAVE_VERSION} from "../../src/core/save/save";

describe("autonomous adventurer simulation",()=>{
  it("creates ten distinct persistent adventurers with class and persona data",()=>{
    const world=createAiWorld(1000);
    expect(AI_AGENT_DEFINITIONS).toHaveLength(10);
    expect(world.agents).toHaveLength(10);
    expect(new Set(world.agents.map(a=>a.id)).size).toBe(10);
    expect(world.agents.every(a=>a.persona.length>0)).toBe(true);
  });
  it("makes deterministic utility decisions for the same agent and world time",()=>{
    const agent=createAiWorld(1000).agents[0];
    expect(chooseAgentActivity(agent,9*60)).toEqual(chooseAgentActivity(agent,9*60));
  });
  it("advances schedules and needs without mutating the original state",()=>{
    const world=createAiWorld(1000);
    const next=stepAiWorld(world,30);
    expect(next.worldMinute).toBe(510);
    expect(next).not.toBe(world);
    expect(world.worldMinute).toBe(480);
    expect(next.agents.some(a=>a.lastActionAt>0)).toBe(true);
    expect(isValidAiWorld(next)).toBe(true);
  });
  it("caps offline settlement at eight hours and is idempotent on a second login",()=>{
    const world=createAiWorld(0);
    const settled=settleAiOffline(world,48*60*60*1000);
    expect(settled.worldMinute).toBe((480+480)%1440);
    expect(settled.lastSimulatedAt).toBe(48*60*60*1000);
    const again=settleAiOffline(settled,48*60*60*1000);
    expect(again.worldMinute).toBe(settled.worldMinute);
  });
  it("round-trips AI state and migrates version-one saves",()=>{
    const character=createCharacter();
    const quests=createQuestJournal();
    const save=createGameSave(character,quests,1234);
    expect(parseGameSave(JSON.stringify(save))?.aiWorld.agents).toHaveLength(10);
    const legacy={version:1,savedAt:1234,character,quests};
    const migrated=parseGameSave(JSON.stringify(legacy));
    expect(migrated?.version).toBe(SAVE_VERSION);
    expect(migrated?.aiWorld.agents).toHaveLength(10);
  });
  it("rejects malformed AI state",()=>{
    const save=createGameSave(createCharacter(),createQuestJournal(),1234);
    expect(parseGameSave(JSON.stringify({...save,aiWorld:{...save.aiWorld,agents:[]}}))).toBeNull();
  });
});
