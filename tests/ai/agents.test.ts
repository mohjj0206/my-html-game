import {describe,expect,it} from "vitest";
import {ACTIVE_WORLD_MINUTE_MS,AI_AGENT_DEFINITIONS,advanceAiWorldByElapsedTime,chooseAgentActivity,createAiWorld,isValidAiWorld,partyFormationTarget,settleAiOffline,stepAiWorld} from "../../src/core/ai/agents";
import {createCharacter} from "../../src/core/character/character";
import {createQuestJournal} from "../../src/core/quests/quests";
import {createGameSave,parseGameSave,SAVE_VERSION} from "../../src/core/save/save";
import {isForestWalkable} from "../../src/core/world/forest";
import {isWalkable} from "../../src/core/world/map";
import {decideMonsterBehavior} from "../../src/core/ai/monsterBrain";
import {buildPlayerGreeting,interactWithAgent,relationshipLabel,resolveAiSupportRequests,resolveSocialInteractions} from "../../src/core/ai/social";

describe("autonomous adventurer simulation",()=>{
 it("creates ten distinct persistent adventurers with class and persona data",()=>{
  const world=createAiWorld(1000);
  expect(AI_AGENT_DEFINITIONS).toHaveLength(10);
  expect(world.agents).toHaveLength(10);
  expect(new Set(world.agents.map(a=>a.id)).size).toBe(10);
  expect(world.agents.every(a=>a.persona.length>0)).toBe(true);
 });
 it("prioritizes rest over hunting when a companion is critically injured",()=>{
  const agent={...createAiWorld(0).agents.find(item=>item.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,stamina:90,companionHp:15,companionMp:55};
  expect(chooseAgentActivity(agent,10*60).activity).toBe("rest");
 });
 it("keeps an unconscious companion resting and out of a party until revival",()=>{
  const world=createAiWorld(0);
  const downed={...world.agents.find(item=>item.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,state:"working" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},lastActionAt:480,companionHp:0,companionMp:0,companionDownUntilMinute:510};
  expect(chooseAgentActivity(downed,481).activity).toBe("rest");
  const next=stepAiWorld({...world,worldMinute:480,agents:world.agents.map(agent=>agent.id===downed.id?downed:agent)},1);
  const updated=next.agents.find(agent=>agent.id===downed.id)!;
  expect(updated.activity).toBe("rest");
  expect(updated.state).toBe("resting");
  expect(updated.partyId).toBeNull();
  expect(updated.tile).toEqual(downed.tile);
  expect(updated.companionHp).toBe(0);
 });
 it("revives a downed companion at the exact 30-minute deadline between 15-minute resource ticks",()=>{
  const world=createAiWorld(0);
  const downed={...world.agents.find(item=>item.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,state:"working" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},lastActionAt:481,companionHp:0,companionMp:0,companionDownUntilMinute:511};
  const start={...world,worldMinute:481,agents:world.agents.map(agent=>agent.id===downed.id?downed:agent)};
  const before=stepAiWorld(start,29).agents.find(agent=>agent.id===downed.id)!;
  expect(before.companionHp).toBe(0);
  expect(before.companionDownUntilMinute).toBe(511);
  const atDeadline=stepAiWorld({...start,worldMinute:510,agents:stepAiWorld(start,29).agents},1).agents.find(agent=>agent.id===downed.id)!;
  expect(atDeadline.companionHp).toBeGreaterThan(0);
  expect(atDeadline.companionDownUntilMinute).toBeUndefined();
  expect(atDeadline.activity).toBe("rest");
 });
 it("forces a wounded companion to rest until HP and stamina recover above hunt thresholds",()=>{
  const agent={...createAiWorld(0).agents[0],zone:"forest" as const,activity:"hunt" as const,stamina:34,companionHp:50,companionMp:55};
  expect(chooseAgentActivity(agent,10*60)).toMatchObject({activity:"rest",reason:"戰後資源不足，休整至可安全冒險"});
  expect(chooseAgentActivity({...agent,stamina:90,companionHp:92},10*60).activity).toBe("hunt");
 });
 it("prioritizes rest when a mage companion has depleted mana",()=>{
  const agent={...createAiWorld(0).agents.find(item=>item.id==="celeste")!,zone:"forest" as const,activity:"hunt" as const,stamina:90,companionHp:76,companionMp:0};
  expect(chooseAgentActivity(agent,10*60).activity).toBe("rest");
 });
 it("keeps a recently revived companion resting until minimum hunt resources are restored",()=>{
  const agent={...createAiWorld(0).agents.find(item=>item.classId==="warrior")!,activity:"hunt" as const,stamina:22,companionHp:30,companionMp:6};
  expect(chooseAgentActivity(agent,10*60).activity).toBe("rest");
 });
 it("does not force healthy companions to rest solely because they are companions",()=>{
  const agent={...createAiWorld(0).agents.find(item=>item.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,stamina:90,companionHp:92,companionMp:55};
  expect(chooseAgentActivity(agent,10*60).activity).toBe("hunt");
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
  expect(next.agents.some(a=>a.tile.col!==world.agents.find(old=>old.id===a.id)!.tile.col||a.tile.row!==world.agents.find(old=>old.id===a.id)!.tile.row)).toBe(true);
  expect(isValidAiWorld(next)).toBe(true);
 });
 it("catches up elapsed foreground world time after a background tab resumes",()=>{
  const world=createAiWorld(1000);
  const next=advanceAiWorldByElapsedTime(world,1000+3*ACTIVE_WORLD_MINUTE_MS);
  expect(next.worldMinute).toBe(483);
  expect(next.lastSimulatedAt).toBe(1000+3*ACTIVE_WORLD_MINUTE_MS);
  expect(world.worldMinute).toBe(480);
 });
 it("bounds background catch-up and advances no more than the configured maximum",()=>{
  const world=createAiWorld(0);
  const next=advanceAiWorldByElapsedTime(world,1000*ACTIVE_WORLD_MINUTE_MS);
  expect(next.worldMinute).toBe((480+480)%1440);
  expect(next.lastSimulatedAt).toBe(1000*ACTIVE_WORLD_MINUTE_MS);
 });
 it("does not advance or move the timestamp backwards when the system clock changes",()=>{
  const world=createAiWorld(10_000);
  expect(advanceAiWorldByElapsedTime(world,9_000)).toBe(world);
  expect(advanceAiWorldByElapsedTime(world,10_000+ACTIVE_WORLD_MINUTE_MS-1)).toBe(world);
 });
 it("does not rewind the offline simulation timestamp when the system clock moves backwards",()=>{
  const world=createAiWorld(10_000);
  const settled=settleAiOffline(world,9_000);
  expect(settled).toBe(world);
  expect(settled.lastSimulatedAt).toBe(10_000);
 });
 it("does not replay a capped offline interval after it has been consumed",()=>{
  const world=createAiWorld(0);
  const settled=settleAiOffline(world,48*60*60*1000);
  const again=settleAiOffline(settled,48*60*60*1000);
  expect(again.worldMinute).toBe(settled.worldMinute);
  expect(again.lastSimulatedAt).toBe(settled.lastSimulatedAt);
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
 it("normalizes legacy millisecond action timestamps without discarding existing saves",()=>{
  const world=createAiWorld(0);
  const legacy={...world,agents:world.agents.map(a=>({...a,lastActionAt:1700000000000}))};
  expect(isValidAiWorld(legacy)).toBe(true);
  const next=stepAiWorld(legacy,1);
  expect(next.agents.every(a=>a.lastActionAt<1440)).toBe(true);
 });
 it("keeps a hunting follower in an adjacent slot that tracks the leader's latest tile",()=>{
  const world=createAiWorld(0);
  const leader={...world.agents.find(agent=>agent.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8}};
  const follower={...world.agents.find(agent=>agent.id==="borin")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:9,row:8}};
  const first=partyFormationTarget(follower,[leader,follower]);
  expect(first).toEqual({col:11,row:8});
  const movedLeader={...leader,tile:{col:12,row:9}};
  const next=partyFormationTarget(follower,[movedLeader,follower]);
  expect(next).toEqual({col:13,row:9});
  expect(partyFormationTarget(leader,[leader,follower])).toBeNull();
 });
 it("switches monster behavior between patrol, chase, attack and retreat",()=>{
  const home={col:12,row:8};
  expect(decideMonsterBehavior(home,{col:2,row:2},home,0,48,48).behavior).toBe("patrol");
  expect(decideMonsterBehavior(home,{col:8,row:8},home,1,48,48).behavior).toBe("chase");
  expect(decideMonsterBehavior(home,{col:13,row:8},home,2,48,48).behavior).toBe("attack");
  expect(decideMonsterBehavior(home,{col:16,row:8},home,3,4,48).behavior).toBe("retreat");
 });
 it("creates deterministic nearby conversations, memories and reciprocal relationships",()=>{
  const world=createAiWorld(0);
  const first={...world.agents.find(agent=>agent.id==="aria")!,activity:"social" as const,tile:{col:10,row:8}};
  const second={...world.agents.find(agent=>agent.id==="borin")!,activity:"rest" as const,tile:{col:11,row:8}};
  const result=resolveSocialInteractions([first,second],495);
  expect(result).not.toBeNull();
  expect(result?.participants).toEqual(["aria","borin"]);
  const updatedFirst=result!.agents.find(agent=>agent.id==="aria")!;
  const updatedSecond=result!.agents.find(agent=>agent.id==="borin")!;
  expect(updatedFirst.relationships?.borin).toBe(2);
  expect(updatedSecond.relationships?.aria).toBe(2);
  expect(updatedFirst.memories?.[0]).toContain("波林");
  expect(updatedFirst.lastDialogue).toBe(updatedSecond.lastDialogue);
  expect(resolveSocialInteractions(result!.agents,510)).toBeNull();
 });
 it("does not create conversations between distant or different-zone agents",()=>{
  const world=createAiWorld(0);
  const first={...world.agents[0],activity:"social" as const,tile:{col:1,row:1}};
  const second={...world.agents[1],activity:"rest" as const,tile:{col:9,row:9}};
  expect(resolveSocialInteractions([first,second],495)).toBeNull();
  expect(resolveSocialInteractions([first,{...second,zone:"forest" as const}],495)).toBeNull();
 });
 it("lets the player shape an AI relationship through meaningful dialogue choices",()=>{
  const agent=createAiWorld(0).agents[0];
  const asked=interactWithAgent(agent,"ask",500);
  expect(asked.accepted).toBe(true);
  expect(asked.relationship).toBe(1);
  expect(asked.agent.memories?.at(-1)).toContain("詢問近況");
  const helped=interactWithAgent(asked.agent,"help",511);
  expect(helped.relationship).toBe(6);
  expect(helped.agent.morale).toBeGreaterThan(agent.morale);
  const insulted=interactWithAgent(helped.agent,"insult",522);
  expect(insulted.relationship).toBe(-2);
  expect(insulted.agent.morale).toBeLessThan(helped.agent.morale);
 });
 it("bounds AI personal memory to the latest twelve player and resident events",()=>{
  let agent=createAiWorld(0).agents[0];
  for(let minute=480;minute<720;minute+=10)agent=interactWithAgent(agent,"ask",minute).agent;
  expect(agent.memories).toHaveLength(12);
  expect(agent.memories?.[0]).toContain("第600分鐘");
  expect(agent.relationships?.player).toBe(24);
 });
 it("prevents repeated player interaction from farming relationship points",()=>{
  const agent=createAiWorld(0).agents[0];
  const first=interactWithAgent(agent,"help",500);
  const blocked=interactWithAgent(first.agent,"help",505);
  expect(blocked.accepted).toBe(false);
  expect(blocked.relationship).toBe(5);
  expect(blocked.agent).toBe(first.agent);
 });
 it("allows a trusted nearby companion to spend supplies supporting a tired adventurer",()=>{
  const world=createAiWorld(0);
  const requester={...world.agents.find(agent=>agent.id==="aria")!,zone:"forest" as const,tile:{col:10,row:8},stamina:20,relationships:{borin:30}};
  const helper={...world.agents.find(agent=>agent.id==="borin")!,zone:"forest" as const,tile:{col:11,row:8},stamina:70,supplies:2,relationships:{aria:35}};
  const result=resolveAiSupportRequests([requester,helper],600)!;
  const supported=result.find(agent=>agent.id==="aria")!;
  const supporter=result.find(agent=>agent.id==="borin")!;
  expect(supported.stamina).toBe(32);
  expect(supported.relationships?.borin).toBe(32);
  expect(supporter.supplies).toBe(1);
  expect(supporter.memories?.at(-1)).toContain("支援");
  expect(resolveAiSupportRequests(result,615)).toBeNull();
 });
 it("does not let strangers or hostile companions provide free support",()=>{
  const world=createAiWorld(0);
  const requester={...world.agents[0],zone:"forest" as const,tile:{col:10,row:8},stamina:10};
  const helper={...world.agents[1],zone:"forest" as const,tile:{col:11,row:8},stamina:70,supplies:2};
  expect(resolveAiSupportRequests([requester,helper],600)).toBeNull();
  expect(resolveAiSupportRequests([{...requester,relationships:{borin:-30}},{...helper,relationships:{aria:-30}}],600)).toBeNull();
 });
 it("uses remembered player choices to shape the next greeting",()=>{
  const agent=createAiWorld(0).agents[0];
  const helped=interactWithAgent(agent,"help",500).agent;
  expect(buildPlayerGreeting(helped)).toContain("伸出援手");
  const insulted=interactWithAgent({...helped,lastPlayerInteractionMinute:480},"insult",511).agent;
  expect(buildPlayerGreeting(insulted)).toContain("不愉快");
 });
 it("classifies relationship strength",()=>{
  expect(relationshipLabel(0)).toBe("初識");
  expect(relationshipLabel(30)).toBe("好友");
  expect(relationshipLabel(70)).toBe("摯友");
  expect(relationshipLabel(-30)).toBe("不合");
 });
 it("rejects malformed AI state",()=>{
  const save=createGameSave(createCharacter(),createQuestJournal(),1234);
  expect(parseGameSave(JSON.stringify({...save,aiWorld:{...save.aiWorld,agents:[]}}))).toBeNull();
 });
 it("keeps every adventurer on a walkable tile in the correct zone",()=>{
  const world=stepAiWorld(createAiWorld(0),120);
  for(const agent of world.agents)expect((agent.zone==="forest"?isForestWalkable:isWalkable)(agent.tile.col,agent.tile.row)).toBe(true);
 });
 it("does not repeat a hunt on every minute tick",()=>{
  const world=createAiWorld(0);
  const agent=world.agents.find(a=>a.id==="aria")!;
  const hunting={...world,agents:world.agents.map(a=>a.id===agent.id?{...a,zone:"forest" as const,tile:{col:10,row:8},activity:"hunt" as const,lastActionAt:480}:a)};
  const once=stepAiWorld(hunting,1).agents.find(a=>a.id==="aria")!;
  const twice=stepAiWorld({...hunting,worldMinute:481,agents:hunting.agents.map(a=>a.id==="aria"?once:a)},1).agents.find(a=>a.id==="aria")!;
  expect(once.lastHuntMinute).toBe(481);
  expect(twice.completedHunts).toBe(once.completedHunts);
  expect(twice.adventureXp).toBe(once.adventureXp);
 });
});
