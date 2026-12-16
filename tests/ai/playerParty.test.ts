import {describe,expect,it} from "vitest";
import {createAiWorld,isValidAiWorld} from "../../src/core/ai/agents";
import {findPlayerCompanionFollowTile,inviteAgentToPlayerParty,dismissPlayerParty,isValidPlayerParty} from "../../src/core/ai/playerParty";
import {createCharacter} from "../../src/core/character/character";
import {createQuestJournal} from "../../src/core/quests/quests";
import {createGameSave,parseGameSave,SAVE_VERSION} from "../../src/core/save/save";

describe("player and AI companion party",()=>{
  const world=createAiWorld(0);
  const trusted={...world.agents[0],zone:"village" as const,tile:{col:10,row:8},stamina:80,morale:70,relationships:{player:25}};
  const player={zone:"village" as const,tile:{col:10,row:9}};
  it("accepts a nearby trusted and rested resident and records the invitation",()=>{
    const result=inviteAgentToPlayerParty(trusted,player,500,null);
    expect(result.accepted).toBe(true);
    expect(result.state?.memberId).toBe(trusted.id);
    expect(result.agent.memories?.at(-1)).toContain("接受");
    expect(result.agent.companionHp).toBe(92);
    expect(result.agent.companionMp).toBe(55);
  });
  it("explains refusal when trust, stamina, morale, distance or activity is unsuitable",()=>{
    expect(inviteAgentToPlayerParty({...trusted,relationships:{player:0}},player,500,null).reason).toContain("不夠熟悉");
    expect(inviteAgentToPlayerParty({...trusted,stamina:10},player,500,null).reason).toContain("體力不足");
    expect(inviteAgentToPlayerParty({...trusted,morale:10},player,500,null).reason).toContain("心情不佳");
    expect(inviteAgentToPlayerParty({...trusted,activity:"return"},player,500,null).reason).toContain("返回");
    expect(inviteAgentToPlayerParty(trusted,{...player,tile:{col:1,row:1}},500,null).reason).toContain("距離太遠");
  });
  it("prevents a second party member and rate-limits repeated invitations",()=>{
    const existing={memberId:"borin",joinedAt:480,lastInviteAt:480};
    expect(inviteAgentToPlayerParty(trusted,player,500,existing).reason).toContain("已有隊友");
    const first=inviteAgentToPlayerParty(trusted,player,500,null);
    expect(inviteAgentToPlayerParty(first.agent,player,510,null).reason).toContain("時間考慮");
  });
  it("dismisses only the current member without erasing relationship or cooldown",()=>{
    const first=inviteAgentToPlayerParty(trusted,player,500,null);
    const dismissed=dismissPlayerParty(first.state,first.agent,520);
    expect(dismissed.accepted).toBe(true);
    expect(dismissed.state).toBeNull();
    expect(dismissed.agent.relationships?.player).toBe(25);
    expect(inviteAgentToPlayerParty(dismissed.agent,player,525,null).reason).toContain("時間考慮");
  });
  it("chooses a free adjacent walkable follow tile and rejects fully blocked surroundings",()=>{
    const target=findPlayerCompanionFollowTile(player);
    expect(target).not.toBeNull();
    const blocked=[{col:11,row:10},{col:9,row:10},{col:11,row:8},{col:9,row:8}];
    expect(findPlayerCompanionFollowTile(player,blocked)).toBeNull();
    expect(target).toBeTruthy();
  });
  it("validates party references and persists party state in version-three saves",()=>{
    const state={memberId:trusted.id,joinedAt:500,lastInviteAt:500};
    expect(isValidPlayerParty(state,world)).toBe(true);
    expect(isValidPlayerParty({...state,memberId:"unknown"},world)).toBe(false);
    const save=createGameSave(createCharacter(),createQuestJournal(),1234,world,state);
    expect(save.version).toBe(SAVE_VERSION);
    const loaded=parseGameSave(JSON.stringify(save));
    expect(loaded?.playerParty).toEqual(state);
    const loadedCompanion=loaded?.aiWorld.agents.find(agent=>agent.id===trusted.id);
    expect(loadedCompanion?.companionHp).toBe(92);
    expect(loadedCompanion?.companionMp).toBe(55);
    expect(isValidAiWorld(save.aiWorld)).toBe(true);
  });
  it("migrates version-two saves with an empty player party",()=>{
    const v2={version:2,savedAt:1234,character:createCharacter(),quests:createQuestJournal(),aiWorld:world};
    const migrated=parseGameSave(JSON.stringify(v2));
    expect(migrated?.version).toBe(3);
    expect(migrated?.playerParty).toBeNull();
  });
});
