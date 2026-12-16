import {describe,expect,it} from "vitest";
import {assignHuntingParties,resolveAgentHunt,resolvePartyHunt,resolveReadyPartyHunts} from "../../src/core/ai/adventures";
import {createAiWorld,stepAiWorld} from "../../src/core/ai/agents";
import {createCharacter} from "../../src/core/character/character";
import {choosePartyMonsterTarget,simulatePartyCombat,supportHeal} from "../../src/core/ai/tactics";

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


  it("pairs trusted hunters before strangers using reciprocal relationship scores",()=>{
    const agents=createAiWorld(0).agents.map((agent,index)=>({...agent,zone:"forest" as const,activity:index<4?"hunt" as const:"rest" as const}));
    const aria=agents.find(agent=>agent.id==="aria")!;
    const borin=agents.find(agent=>agent.id==="borin")!;
    const celeste=agents.find(agent=>agent.id==="celeste")!;
    const darin=agents.find(agent=>agent.id==="darin")!;
    aria.relationships={borin:45,celeste:8};
    borin.relationships={aria:35,celeste:0};
    celeste.relationships={aria:8,darin:0};
    const paired=assignHuntingParties(agents);
    expect(paired.find(agent=>agent.id==="aria")?.partyId).toBe(paired.find(agent=>agent.id==="borin")?.partyId);
    expect(paired.find(agent=>agent.id==="celeste")?.partyId).toBe(paired.find(agent=>agent.id===darin.id)?.partyId);
  });

  it("leaves exhausted or hostile hunters without a forced party",()=>{
    const agents=createAiWorld(0).agents.slice(0,2).map((agent,index)=>({...agent,zone:"forest" as const,activity:"hunt" as const,stamina:index===0?10:80,relationships:{[index===0?"borin":"aria"]:-30}}));
    const paired=assignHuntingParties(agents);
    expect(paired.every(agent=>agent.partyId===null)).toBe(true);
  });

  it("never assigns or settles a hunting party with an unconscious companion",()=>{
    const world=createAiWorld(0);
    const warrior={...world.agents.find(agent=>agent.classId==="warrior")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},companionHp:0,companionMp:0,companionDownUntilMinute:630};
    const mage={...world.agents.find(agent=>agent.classId==="mage")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:9},companionHp:40,companionMp:30};
    const assigned=assignHuntingParties([warrior,mage]);
    expect(assigned.every(agent=>agent.partyId===null)).toBe(true);
    const settled=resolveReadyPartyHunts([warrior,mage],600);
    expect(settled.every(agent=>agent.lastHuntMinute===undefined)).toBe(true);
    expect(settled.map(agent=>agent.adventureXp)).toEqual([warrior.adventureXp,mage.adventureXp]);
  });

  it("excludes companions below HP, mana or stamina thresholds from new hunting parties",()=>{
    const world=createAiWorld(0);
    const lowHp={...world.agents[0],zone:"forest" as const,activity:"hunt" as const,companionHp:40,companionMp:55,stamina:90};
    const ready={...world.agents[1],zone:"forest" as const,activity:"hunt" as const,companionHp:120,companionMp:30,stamina:90};
    expect(assignHuntingParties([lowHp,ready]).every(agent=>agent.partyId===null)).toBe(true);
    const lowMana={...world.agents.find(agent=>agent.classId==="mage")!,zone:"forest" as const,activity:"hunt" as const,companionHp:76,companionMp:20,stamina:90};
    expect(assignHuntingParties([lowMana,ready]).every(agent=>agent.partyId===null)).toBe(true);
    const exhausted={...ready,stamina:34};
    expect(assignHuntingParties([exhausted,{...ready,id:"second"}]).every(agent=>agent.partyId===null)).toBe(true);
  });

  it("puts player companions into post-battle rest and clears the completed hunt party",()=>{
    const world=createAiWorld(0);
    const first={...world.agents.find(agent=>agent.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},companionHp:92,companionMp:55};
    const second={...world.agents.find(agent=>agent.id==="borin")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:9},companionHp:120,companionMp:30};
    const [a,b]=resolvePartyHunt(first,second,"slime","510:hunt-aria-borin");
    expect(a.activity).toBe("rest");
    expect(b.activity).toBe("rest");
    expect(a.state).toBe("resting");
    expect(b.state).toBe("resting");
    expect(a.partyId).toBeNull();
    expect(b.partyId).toBeNull();
    expect(a.lastActionAt).toBe(510);
    expect(b.lastActionAt).toBe(510);
  });

  it("shares one deterministic party encounter and does not duplicate loot",()=>{
    const world=createAiWorld(0);
    const first={...world.agents.find(a=>a.id==="aria")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8}};
    const second={...world.agents.find(a=>a.id==="borin")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:9}};
    const one=resolvePartyHunt(first,second,"slime","party-fixed");
    const two=resolvePartyHunt(first,second,"slime","party-fixed");
    expect(one).toEqual(two);
    expect(one[0].adventureXp).toBe(one[1].adventureXp);
    expect((one[0].adventureLoot??[]).length+(one[1].adventureLoot??[]).length).toBeLessThanOrEqual(1);
    expect(one.every(agent=>agent.completedHunts===1)).toBe(true);
    expect(one[0].relationships?.[one[1].id]).toBe(4);
    expect(one[1].relationships?.[one[0].id]).toBe(4);
    expect(one[0].memories?.at(-1)).toContain(one[1].name);
    expect(one[1].memories?.at(-1)).toContain(one[0].name);
  });

  it("persists player companion HP and MP spent during a shared party encounter",()=>{
    const world=createAiWorld(0);
    const warrior={...world.agents.find(agent=>agent.classId==="warrior")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},companionHp:60,companionMp:30};
    const mage={...world.agents.find(agent=>agent.classId==="mage")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:9},companionHp:38,companionMp:45};
    const [nextWarrior,nextMage]=resolvePartyHunt(warrior,mage,"wolf","510:hunt-aria-borin");
    expect(nextWarrior.companionHp).toBeLessThanOrEqual(60);
    expect(nextWarrior.companionMp).toBeLessThanOrEqual(30);
    expect(nextMage.companionMp).toBeLessThan(45);
    expect(nextMage.companionHp).toBeLessThanOrEqual(38);
  });

  it("marks a defeated player companion down and schedules revival once",()=>{
    const world=createAiWorld(0);
    const warrior={...world.agents.find(agent=>agent.classId==="warrior")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:8},stamina:10,companionHp:1,companionMp:0};
    const mage={...world.agents.find(agent=>agent.classId==="mage")!,zone:"forest" as const,activity:"hunt" as const,partyId:"hunt-aria-borin",tile:{col:10,row:9},stamina:10,companionHp:1,companionMp:0};
    const [nextWarrior,nextMage]=resolvePartyHunt(warrior,mage,"wolf","510:hunt-aria-borin");
    const defeated=[nextWarrior,nextMage].find(agent=>agent.companionHp===0);
    expect(defeated).toBeDefined();
    expect(defeated?.companionDownUntilMinute).toBe(540);
  });

  it("applies companion equipment and combat tactics to autonomous party battles",()=>{
    const world=createAiWorld(0);
    const baseWarrior={...world.agents.find(agent=>agent.classId==="warrior")!,stamina:90};
    const mage={...world.agents.find(agent=>agent.classId==="mage")!,stamina:90};
    const baseline=simulatePartyCombat([baseWarrior,mage],"wolf");
    const aggressive=simulatePartyCombat([{...baseWarrior,equipment:{weapon:"鐵劍",armor:null},combatTactic:"aggressive"},mage],"wolf");
    const defensive=simulatePartyCombat([{...baseWarrior,equipment:{weapon:null,armor:"皮革護甲"},combatTactic:"defensive"},mage],"wolf");
    const warriorDamage=(events:string[])=>events.filter(event=>event.startsWith(baseWarrior.name)&&event.includes("造成")).map(event=>Number(event.match(/造成 (\d+) 傷害/)?.[1]??0));
    expect(warriorDamage(aggressive.events)[0]).toBeGreaterThan(warriorDamage(baseline.events)[0]);
    const baselineWarrior=baseline.members.find(member=>member.agent.id===baseWarrior.id)!;
    const defensiveWarrior=defensive.members.find(member=>member.agent.id===baseWarrior.id)!;
    expect(defensiveWarrior.character.hp).toBeGreaterThanOrEqual(baselineWarrior.character.hp);
  });

  it("uses class roles in deterministic party combat and records a battle log",()=>{
    const world=createAiWorld(0);
    const warrior={...world.agents.find(a=>a.classId==="warrior")!,stamina:90};
    const mage={...world.agents.find(a=>a.classId==="mage")!,stamina:90};
    const one=simulatePartyCombat([warrior,mage],"wolf");
    const two=simulatePartyCombat([warrior,mage],"wolf");
    expect(one).toEqual(two);
    expect(one.events.some(event=>event.includes(warrior.name))).toBe(true);
    expect(one.events.some(event=>event.includes(mage.name))).toBe(true);
    expect(one.rounds).toBeGreaterThan(0);
  });

  it("lets mages rescue a critically wounded ally with a deterministic mana cost",()=>{
    const world=createAiWorld(0);
    const mageAgent=world.agents.find(agent=>agent.classId==="mage")!;
    const warriorAgent=world.agents.find(agent=>agent.classId==="warrior")!;
    const mage={agent:mageAgent,character:{...createCharacter("mage"),mp:40},threat:0};
    const warrior={agent:warriorAgent,character:{...createCharacter("warrior"),hp:30},threat:12};
    const healed=supportHeal(mage,warrior);
    expect(healed).toBeGreaterThan(0);
    expect(warrior.character.hp).toBeGreaterThan(30);
    expect(mage.character.mp).toBe(22);
    expect(supportHeal(mage,warrior)).toBe(0);
  });

  it("uses monster temperament and accumulated threat to select different targets",()=>{
    const world=createAiWorld(0);
    const first={agent:world.agents[0],character:{...createCharacter("ranger"),hp:80},threat:10};
    const second={agent:world.agents[1],character:{...createCharacter("warrior"),hp:125},threat:35};
    expect(choosePartyMonsterTarget([first,second],"wolf")?.agent.id).toBe(second.agent.id);
    expect(choosePartyMonsterTarget([first,second],"slime")?.agent.id).toBe(first.agent.id);
  });

  it("records mage support actions in party combat events",()=>{
    const world=createAiWorld(0);
    const warrior={...world.agents.find(agent=>agent.classId==="warrior")!,stamina:90};
    const mage={...world.agents.find(agent=>agent.classId==="mage")!,stamina:90};
    const result=simulatePartyCombat([warrior,mage],"wolf");
    expect(result.supportActions).toBeGreaterThanOrEqual(0);
    expect(result.finalThreat[warrior.id]).toBeGreaterThan(0);
    expect(result.events.every(event=>typeof event==="string")).toBe(true);
  });

  it("settles a ready party once, then respects both members hunt cooldown",()=>{
    const world=createAiWorld(0);
    const agents=world.agents.slice(0,2).map((agent,index)=>({...agent,zone:"forest" as const,activity:"hunt" as const,partyId:"party-test",tile:{col:10,row:8+index}}));
    const once=resolveReadyPartyHunts(agents,500);
    const again=resolveReadyPartyHunts(once,501);
    expect(once.every(agent=>agent.lastHuntMinute===500)).toBe(true);
    expect(again.map(agent=>agent.adventureXp)).toEqual(once.map(agent=>agent.adventureXp));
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
