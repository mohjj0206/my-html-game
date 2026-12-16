import {describe,expect,it} from "vitest";
import {createAiWorld,isValidAiWorld} from "../../src/core/ai/agents";
import {findPlayerCompanionFollowTile,findPlayerPartyFormationTile,inviteAgentToPlayerParty,dismissPlayerParty,isValidPlayerParty,PLAYER_PARTY_LIMIT,type PlayerPartyState} from "../../src/core/ai/playerParty";
import {createCharacter} from "../../src/core/character/character";
import {createQuestJournal} from "../../src/core/quests/quests";
import {createGameSave,parseGameSave,SAVE_VERSION} from "../../src/core/save/save";

describe("player and AI companion party",()=>{
 const world=createAiWorld(0);
 const trusted=(index=0)=>({...world.agents[index],zone:"village" as const,tile:{col:10+index,row:8},stamina:80,morale:70,relationships:{player:25}});
 const player={zone:"village" as const,tile:{col:10,row:9}};
 it("accepts nearby trusted residents and initializes their class resources",()=>{
  const result=inviteAgentToPlayerParty(trusted(),player,500,null);
  expect(result.accepted).toBe(true);
  expect(result.state?.memberIds).toEqual([world.agents[0].id]);
  expect(result.state?.memberId).toBe(world.agents[0].id);
  expect(result.agent.memories?.at(-1)).toContain("接受");
  expect(result.agent.companionHp).toBe(92);
  expect(result.agent.companionMp).toBe(55);
 });
 it("explains refusal when trust, stamina, morale, distance or activity is unsuitable",()=>{
  expect(inviteAgentToPlayerParty({...trusted(),relationships:{player:0}},player,500,null).reason).toContain("不夠熟悉");
  expect(inviteAgentToPlayerParty({...trusted(),stamina:10},player,500,null).reason).toContain("體力不足");
  expect(inviteAgentToPlayerParty({...trusted(),morale:10},player,500,null).reason).toContain("心情不佳");
  expect(inviteAgentToPlayerParty({...trusted(),activity:"return"},player,500,null).reason).toContain("返回");
  expect(inviteAgentToPlayerParty(trusted(),{...player,tile:{col:1,row:1}},500,null).reason).toContain("距離太遠");
 });
 it("supports three companions and rejects a fourth or duplicate member",()=>{
  let state:PlayerPartyState|null=null;
  for(let i=0;i<PLAYER_PARTY_LIMIT;i++){
   const result=inviteAgentToPlayerParty(trusted(i),player,500+i,state);
   expect(result.accepted).toBe(true);state=result.state;
  }
  const full=inviteAgentToPlayerParty(trusted(3),player,510,state);
  expect(full.accepted).toBe(false);
  expect(full.reason).toContain("隊伍已滿");
  const duplicate=inviteAgentToPlayerParty(trusted(0),player,510,state);
  expect(duplicate.reason).toContain("已經在");
 });
 it("enforces per-resident invitation cooldown",()=>{
  const first=inviteAgentToPlayerParty(trusted(),player,500,null);
  expect(inviteAgentToPlayerParty(first.agent,player,510,null).reason).toContain("時間考慮");
 });
 it("dismisses one selected member while retaining the rest of the party",()=>{
  let state:PlayerPartyState|null=null;
  for(let i=0;i<3;i++)state=inviteAgentToPlayerParty(trusted(i),player,500+i,state).state;
  const dismissed=dismissPlayerParty(state,{...trusted(1),companionHp:76,companionMp:90},530);
  expect(dismissed.accepted).toBe(true);
  expect(dismissed.state?.memberIds).toEqual([world.agents[0].id,world.agents[2].id]);
  expect(dismissed.state?.memberId).toBe(world.agents[0].id);
  expect(dismissed.agent.relationships?.player).toBe(25);
  expect(dismissPlayerParty(dismissed.state,{...trusted(1)},531).accepted).toBe(false);
 });
 it("returns dismissed residents to an autonomous idle schedule without discarding their progression",()=>{
  const joined=inviteAgentToPlayerParty(trusted(),player,500,null);
  const progressed={...joined.agent,adventureLevel:4,adventureXp:35,companionHp:42,companionMp:18,stamina:25,activity:"hunt" as const,state:"working" as const,lastActionAt:700};
  const dismissed=dismissPlayerParty(joined.state,progressed,720);
  expect(dismissed.accepted).toBe(true);
  expect(dismissed.agent.activity).toBe("social");
  expect(dismissed.agent.state).toBe("idle");
  expect(dismissed.agent.lastActionAt).toBe(720);
  expect(dismissed.agent.adventureLevel).toBe(4);
  expect(dismissed.agent.adventureXp).toBe(35);
  expect(dismissed.agent.companionHp).toBe(42);
  expect(dismissed.agent.companionMp).toBe(18);
  expect(dismissed.agent.stamina).toBe(25);
 });
 it("chooses a free adjacent walkable follow tile and rejects fully blocked surroundings",()=>{
  expect(findPlayerCompanionFollowTile(player)).not.toBeNull();
  const blocked=[{col:11,row:10},{col:9,row:10},{col:11,row:8},{col:9,row:8},{col:11,row:9},{col:9,row:9},{col:10,row:10},{col:10,row:8}];
  expect(findPlayerCompanionFollowTile(player,blocked)).toBeNull();
 });
 it("places warriors on the threat-facing side and ranged classes behind the player",()=>{
  const occupied=[{col:11,row:9}];
  const warrior=findPlayerPartyFormationTile("warrior",player,{col:13,row:9},occupied);
  const mage=findPlayerPartyFormationTile("mage",player,{col:13,row:9},occupied);
  const ranger=findPlayerPartyFormationTile("ranger",player,{col:13,row:9},occupied);
  expect(warrior).toEqual({col:10,row:10});
  expect(mage).toEqual({col:9,row:9});
  expect(ranger).toEqual({col:9,row:9});
  expect(warrior).not.toEqual(mage);
 });
 it("validates and persists a multi-member party in version-five saves",()=>{
  let state:PlayerPartyState|null=null;
  for(let i=0;i<3;i++)state=inviteAgentToPlayerParty(trusted(i),player,500+i,state).state;
  expect(isValidPlayerParty(state,world)).toBe(true);
  expect(isValidPlayerParty({memberId:state!.memberId,joinedAt:state!.joinedAt,lastInviteAt:state!.lastInviteAt},world)).toBe(false);
  expect(isValidPlayerParty({...state,memberIds:[...state!.memberIds,"unknown"]},world)).toBe(false);
  const save=createGameSave(createCharacter(),createQuestJournal(),1234,world,state);
  expect(save.version).toBe(SAVE_VERSION);
  const loaded=parseGameSave(JSON.stringify(save));
  expect(loaded?.playerParty?.memberIds).toEqual(state?.memberIds);
  expect(loaded?.aiWorld.agents.filter(agent=>state?.memberIds.includes(agent.id)).every(agent=>agent.companionHp!==undefined&&agent.companionMp!==undefined)).toBe(true);
  expect(isValidAiWorld(save.aiWorld)).toBe(true);
 });
 it("migrates version-three single-member saves and version-two saves",()=>{
  const legacyParty={memberId:world.agents[0].id,joinedAt:500,lastInviteAt:500};
  const v3={version:3,savedAt:1234,character:createCharacter(),quests:createQuestJournal(),aiWorld:world,playerParty:legacyParty};
  const migrated=parseGameSave(JSON.stringify(v3));
  expect(migrated?.version).toBe(SAVE_VERSION);
  expect(migrated?.playerParty?.memberIds).toEqual([world.agents[0].id]);
  const v2={version:2,savedAt:1234,character:createCharacter(),quests:createQuestJournal(),aiWorld:world};
  expect(parseGameSave(JSON.stringify(v2))?.playerParty).toBeNull();
 });
});
