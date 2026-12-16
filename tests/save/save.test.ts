import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/core/character/character";
import { acceptForestPatrol, createQuestJournal } from "../../src/core/quests/quests";
import { createGameSave, parseGameSave, SAVE_VERSION } from "../../src/core/save/save";
import { inviteAgentToPlayerParty, type PlayerPartyState } from "../../src/core/ai/playerParty";

describe("versioned game save", () => {
  it("round-trips character, equipment, inventory and quest progress", () => {
    const character = { ...createCharacter("ranger"), level: 4, xp: 22, gold: 81, inventory: ["木弓", "治療藥水"], equipment: { weapon: "木弓", armor: null } };
    const quests = acceptForestPatrol(createQuestJournal());
    const save = createGameSave(character, quests, 123456);
    const loaded = parseGameSave(JSON.stringify(save));
    expect(loaded).toEqual(save);
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.playerLocation).toEqual({zone:"village",tile:{col:10,row:8}});
  });

  it("persists the player zone and exact tile across reloads",()=>{
    const base=createGameSave(createCharacter(),createQuestJournal(),123);
    const save=createGameSave(base.character,base.quests,base.savedAt,base.aiWorld,null,{zone:"forest",tile:{col:9,row:8}});
    const loaded=parseGameSave(JSON.stringify(save));
    expect(loaded?.playerLocation).toEqual({zone:"forest",tile:{col:9,row:8}});
  });

  it("migrates version-four saves without a player location to the village spawn",()=>{
    const base=createGameSave(createCharacter(),createQuestJournal(),123);
    const legacy={...base,version:4};
    delete (legacy as Partial<typeof legacy>).playerLocation;
    const loaded=parseGameSave(JSON.stringify(legacy));
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.playerLocation).toEqual({zone:"village",tile:{col:10,row:8}});
  });

  it("persists AI memories and relationship scores across reloads",()=>{
    const base=createGameSave(createCharacter(),createQuestJournal(),123);
    const agent={...base.aiWorld.agents[0],memories:["與波林討論森林"],relationships:{borin:12,player:17},lastSocialMinute:510,lastPlayerInteractionMinute:520,lastDialogue:"一起巡邏吧。"};
    const withSocial={...base,aiWorld:{...base.aiWorld,agents:base.aiWorld.agents.map(item=>item.id===agent.id?agent:item)}};
    const loaded=parseGameSave(JSON.stringify(withSocial));
    expect(loaded?.aiWorld.agents[0].memories).toEqual(["與波林討論森林"]);
    expect(loaded?.aiWorld.agents[0].relationships?.borin).toBe(12);
    expect(loaded?.aiWorld.agents[0].relationships?.player).toBe(17);
    expect(loaded?.aiWorld.agents[0].lastPlayerInteractionMinute).toBe(520);
    expect(loaded?.aiWorld.agents[0].lastDialogue).toBe("一起巡邏吧。");
  });

  it("persists a downed companion's exact HP, MP and revival deadline",()=>{
    const base=createGameSave(createCharacter(),createQuestJournal(),123);
    const original=base.aiWorld.agents[0];
    const downed={...original,companionHp:0,companionMp:4,companionDownUntilMinute:615};
    const world={...base.aiWorld,agents:base.aiWorld.agents.map(agent=>agent.id===original.id?downed:agent)};
    const party={memberId:original.id,memberIds:[original.id],joinedAt:500,lastInviteAt:500};
    const save=createGameSave(base.character,base.quests,base.savedAt,world,party);
    const loaded=parseGameSave(JSON.stringify(save));
    const restored=loaded?.aiWorld.agents.find(agent=>agent.id===original.id);
    expect(restored?.companionHp).toBe(0);
    expect(restored?.companionMp).toBe(4);
    expect(restored?.companionDownUntilMinute).toBe(615);
  });

  it("migrates version-three single-member party saves to the roster format",()=>{
    const base=createGameSave(createCharacter(),createQuestJournal(),123);
    const agent={...base.aiWorld.agents[0],zone:"village" as const,tile:{col:10,row:8},stamina:80,morale:70,relationships:{player:25}};
    const invited=inviteAgentToPlayerParty(agent,{zone:"village",tile:{col:10,row:9}},500,null);
    const legacy={...base,version:3,playerParty:{memberId:agent.id,joinedAt:500,lastInviteAt:500}};
    const loaded=parseGameSave(JSON.stringify(legacy));
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.playerParty?.memberIds).toEqual([agent.id]);
    expect(loaded?.aiWorld.agents.find(item=>item.id===agent.id)?.companionHp).toBe(92);
    expect(invited.accepted).toBe(true);
  });

  it("copies the party roster array so saved data cannot mutate live party state",()=>{
    const party:PlayerPartyState={memberId:"aria",memberIds:["aria","borin"],joinedAt:500,lastInviteAt:510};
    const save=createGameSave(createCharacter(),createQuestJournal(),123,undefined,party);
    save.playerParty?.memberIds.push("celeste");
    expect(party.memberIds).toEqual(["aria","borin"]);
  });

  it("rejects malformed, incomplete and unsupported future saves", () => {
    expect(parseGameSave("{broken")).toBeNull();
    expect(parseGameSave(JSON.stringify({ version: 99, savedAt: 1 }))).toBeNull();
    expect(parseGameSave(JSON.stringify({ version: SAVE_VERSION, savedAt: 1, character: {}, quests: {} }))).toBeNull();
  });

  it("rejects impossible character stats instead of loading corrupted progress", () => {
    const save = createGameSave(createCharacter(), createQuestJournal(), 10);
    const corrupted = { ...save, character: { ...save.character, hp: save.character.maxHp + 999 } };
    expect(parseGameSave(JSON.stringify(corrupted))).toBeNull();
  });

  it("copies mutable arrays and nested state to prevent save aliasing", () => {
    const character = createCharacter();
    const quests = createQuestJournal();
    const save = createGameSave(character, quests, 10);
    save.character.inventory.push("鐵劍");
    save.quests.forestPatrol.defeats = 2;
    expect(character.inventory).toHaveLength(0);
    expect(quests.forestPatrol.defeats).toBe(0);
  });
});
