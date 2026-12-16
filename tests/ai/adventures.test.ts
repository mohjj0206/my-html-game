import {describe,expect,it} from "vitest";
import {assignHuntingParties,resolveAgentHunt} from "../../src/core/ai/adventures";
import {createAiWorld,stepAiWorld} from "../../src/core/ai/agents";

describe("AI autonomous adventures",()=>{
  it("resolves hunts using the shared combat rules and deterministic loot",()=>{
    const agent=createAiWorld(0).agents.find(a=>a.classId==="warrior")!;
    const first=resolveAgentHunt(agent,"slime","fixed-encounter");
    const second=resolveAgentHunt(agent,"slime","fixed-encounter");
    expect(first).toEqual(second);
    expect(first.rounds).toBeGreaterThan(0);
    expect(first.agent.stamina).toBeLessThan(agent.stamina);
    expect(first.won).toBe(true);
    expect(first.xp).toBeGreaterThan(0);
    expect(first.agent.adventureWins).toBe(1);
  });

  it("does not award rewards when an adventurer loses",()=>{
    const agent={...createAiWorld(0).agents[0],stamina:0};
    const result=resolveAgentHunt(agent,"wolf","weak-agent");
    expect(result.won).toBe(false);
    expect(result.xp).toBe(0);
    expect(result.gold).toBe(0);
    expect(result.agent.completedHunts).toBe(0);
  });

  it("pairs forest hunters deterministically and leaves unmatched agents solo",()=>{
    const agents=createAiWorld(0).agents.map((agent,index)=>({...agent,zone:"forest" as const,activity:index<3?"hunt" as const:"rest" as const}));
    const first=assignHuntingParties(agents);
    const second=assignHuntingParties(agents);
    expect(first.map(a=>a.partyId)).toEqual(second.map(a=>a.partyId));
    expect(first.filter(a=>a.partyId!==null).length).toBe(2);
    expect(first.find(a=>a.id==="celeste")?.partyId).toBeNull();
  });

  it("accumulates combat rewards through a scheduled world tick",()=>{
    const world=createAiWorld(0);
    const hunter=world.agents.find(agent=>agent.classId==="warrior")!;
    const hunting={...world,agents:world.agents.map(agent=>agent.id===hunter.id?{...agent,zone:"forest" as const,tile:{col:10,row:8},activity:"hunt" as const,lastActionAt:480}:agent)};
    const next=stepAiWorld(hunting,1);
    const result=next.agents.find(agent=>agent.id===hunter.id)!;
    expect(result.lastHuntMinute).toBe(481);
    expect(result.adventureXp).toBeGreaterThan(0);
    expect(result.adventureWins).toBe(1);
  });;
});
