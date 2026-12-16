import {describe,expect,it} from "vitest";
import {createAiWorld,isValidAiWorld} from "../../src/core/ai/agents";
import {orderCompanionsForAction,selectCompanionGuard,resolveCompanionGuard,resolveCompanionOffense,initializeCompanionResources,recoverCompanionResources,cycleCompanionTactic,companionTacticLabel} from "../../src/core/ai/companionCombat";
import {createCharacter} from "../../src/core/character/character";
import {createMonster} from "../../src/core/combat/monsters";

describe("class-role player companions",()=>{
  const base=createAiWorld(0).agents[0];
  const player=createCharacter("warrior");
  const monster=createMonster("slime");
  const near={col:10,row:8};
  const playerTile={col:10,row:9};
  const monsterTile={col:11,row:8};
  it("cycles and labels persisted companion combat tactics",()=>{
    const companion=initializeCompanionResources({...base,classId:"warrior"});
    const aggressive=cycleCompanionTactic(companion);
    const defensive=cycleCompanionTactic(aggressive);
    const balanced=cycleCompanionTactic(defensive);
    expect(aggressive.combatTactic).toBe("aggressive");
    expect(companionTacticLabel(aggressive.combatTactic)).toBe("積極進攻");
    expect(defensive.combatTactic).toBe("defensive");
    expect(companionTacticLabel(defensive.combatTactic)).toBe("防守保護");
    expect(balanced.combatTactic).toBe("balanced");
  });
  it("scales companion offense by tactic without changing default balance",()=>{
    const balanced=initializeCompanionResources({...base,classId:"ranger",stamina:80,combatTactic:"balanced"});
    const aggressive=initializeCompanionResources({...base,classId:"ranger",stamina:80,combatTactic:"aggressive"});
    const careful=initializeCompanionResources({...base,classId:"ranger",stamina:80,combatTactic:"defensive"});
    const baseline=resolveCompanionOffense(balanced,player,monster,near,playerTile,monsterTile,500);
    const attack=resolveCompanionOffense(aggressive,player,monster,near,playerTile,monsterTile,500);
    const defense=resolveCompanionOffense(careful,player,monster,near,playerTile,monsterTile,500);
    expect(attack.amount).toBeGreaterThan(baseline.amount);
    expect(defense.amount).toBeLessThan(baseline.amount);
  });
  it("lets defensive warriors intercept more damage than aggressive warriors",()=>{
    const defensive=initializeCompanionResources({...base,classId:"warrior",combatTactic:"defensive"});
    const aggressive=initializeCompanionResources({...base,classId:"warrior",combatTactic:"aggressive"});
    const defensiveResult=resolveCompanionGuard(defensive,player,20,near,playerTile,500);
    const aggressiveResult=resolveCompanionGuard(aggressive,player,20,near,playerTile,500);
    expect(defensiveResult.prevented).toBe(11);
    expect(aggressiveResult.prevented).toBe(5);
  });
  it("validates tactic values in persisted AI state",()=>{
    const world=createAiWorld(0);
    world.agents[0]={...world.agents[0],combatTactic:"defensive"};
    expect(isValidAiWorld(world)).toBe(true);
    world.agents[0]={...world.agents[0],combatTactic:"invincible" as never};
    expect(isValidAiWorld(world)).toBe(false);
  });
  it("lets a ranger deal physical ranged damage and enforces an action cooldown",()=>{
    const ranger=initializeCompanionResources({...base,classId:"ranger",stamina:80});
    const first=resolveCompanionOffense(ranger,player,monster,near,playerTile,monsterTile,500);
    expect(first.kind).toBe("attack");
    expect(first.monster.hp).toBeLessThan(monster.hp);
    expect(first.agent.stamina).toBe(74);
    const second=resolveCompanionOffense(first.agent,player,first.monster,near,playerTile,monsterTile,500);
    expect(second.kind).toBe("none");
    expect(second.monster.hp).toBe(first.monster.hp);
  });
  it("lets a mage heal a wounded player and spend companion MP",()=>{
    const mage=initializeCompanionResources({...base,classId:"mage",stamina:80});
    const wounded={...player,hp:40};
    const result=resolveCompanionOffense(mage,wounded,monster,near,playerTile,monsterTile,500);
    expect(result.kind).toBe("heal");
    expect(result.player.hp).toBe(66);
    expect(result.agent.companionMp).toBe(72);
    expect(result.monster.hp).toBe(monster.hp);
  });
  it("uses warrior signature skills with a four-minute cooldown and basic-attack fallback",()=>{
    const warrior=initializeCompanionResources({...base,classId:"warrior",stamina:80});
    const first=resolveCompanionOffense(warrior,player,monster,near,playerTile,monsterTile,500);
    expect(first.message).toContain("旋風斬");
    expect(first.agent.lastCompanionSkillMinute).toBe(500);
    expect(first.agent.stamina).toBe(72);
    const early=resolveCompanionOffense({...first.agent,lastCompanionActionMinute:499},player,first.monster,near,playerTile,monsterTile,502);
    expect(early.message).toContain("重斬");
    expect(early.agent.lastCompanionSkillMinute).toBe(500);
    const readyAgain=resolveCompanionOffense({...early.agent,lastCompanionActionMinute:503},player,early.monster,near,playerTile,monsterTile,504);
    expect(readyAgain.message).toContain("旋風斬");
  });
  it("validates the persisted companion skill cooldown timestamp",()=>{
    const world=createAiWorld(0);
    world.agents[0]={...world.agents[0],lastCompanionSkillMinute:1439};
    expect(isValidAiWorld(world)).toBe(true);
    world.agents[0]={...world.agents[0],lastCompanionSkillMinute:1440};
    expect(isValidAiWorld(world)).toBe(false);
  });
  it("lets a mage cast an arcane bolt when healing is not needed",()=>{
    const mage=initializeCompanionResources({...base,classId:"mage",stamina:80});
    const result=resolveCompanionOffense(mage,player,monster,near,playerTile,monsterTile,500);
    expect(result.kind).toBe("attack");
    expect(result.agent.companionMp).toBe(78);
  });
  it("lets a mage fall back to a staff strike when MP is below the spell cost",()=>{
    const mage=initializeCompanionResources({...base,classId:"mage",stamina:80,companionMp:0});
    const result=resolveCompanionOffense(mage,player,monster,near,playerTile,monsterTile,500);
    expect(result.kind).toBe("attack");
    expect(result.message).toContain("法杖敲擊");
    expect(result.message).toContain("魔力耗盡");
    expect(result.amount).toBeGreaterThan(0);
    expect(result.monster.hp).toBeLessThan(monster.hp);
    expect(result.agent.companionMp).toBe(0);
    expect(result.agent.stamina).toBe(77);
  });
  it("lets a mage use the staff fallback with partial MP without spending the remaining mana",()=>{
    const mage=initializeCompanionResources({...base,classId:"mage",stamina:80,companionMp:5});
    const result=resolveCompanionOffense(mage,player,monster,near,playerTile,monsterTile,500);
    expect(result.kind).toBe("attack");
    expect(result.message).toContain("法杖敲擊");
    expect(result.agent.companionMp).toBe(5);
  });
  it("lets a warrior intercept damage using persistent companion HP",()=>{
    const warrior=initializeCompanionResources({...base,classId:"warrior",stamina:80});
    const result=resolveCompanionGuard(warrior,{...player,hp:90},20,near,playerTile);
    expect(result.prevented).toBe(8);
    expect(result.player.hp).toBe(78);
    expect(result.agent.companionHp).toBe(112);
  });
  it("does not guard when the companion is down or too far away",()=>{
    const down={...initializeCompanionResources({...base,classId:"warrior"}),companionHp:0};
    expect(resolveCompanionGuard(down,player,20,near,playerTile).prevented).toBe(0);
    const healthy=initializeCompanionResources({...base,classId:"warrior"});
    expect(resolveCompanionGuard(healthy,player,20,{col:1,row:1},playerTile).prevented).toBe(0);
  });
  it("applies the full hit to the player when a non-warrior companion cannot intercept",()=>{
    const ranger=initializeCompanionResources({...base,classId:"ranger"});
    const result=resolveCompanionGuard(ranger,{...player,hp:90},20,near,playerTile);
    expect(result.prevented).toBe(0);
    expect(result.player.hp).toBe(70);
  });
  it("does not let a defeated companion continue attacking",()=>{
    const defeated={...initializeCompanionResources({...base,classId:"ranger",stamina:80}),companionHp:0};
    expect(resolveCompanionOffense(defeated,player,monster,near,playerTile,monsterTile,500).kind).toBe("none");
  });
  it("does not act when a companion is exhausted or a mage has no mana before fallback rules",()=>{
    const exhausted=initializeCompanionResources({...base,classId:"ranger",stamina:0});
    expect(resolveCompanionOffense(exhausted,player,monster,near,playerTile,monsterTile,500).kind).toBe("none");
  });
  it("prioritizes emergency mage healing, then frontline and ranged actions",()=>{
    const mage={...initializeCompanionResources({...base,id:"mage",classId:"mage"})};
    const ranger={...initializeCompanionResources({...base,id:"ranger",classId:"ranger"})};
    const warrior={...initializeCompanionResources({...base,id:"warrior",classId:"warrior"})};
    expect(orderCompanionsForAction([ranger,warrior,mage],0.5).map(a=>a.id)).toEqual(["mage","warrior","ranger"]);
    expect(orderCompanionsForAction([mage,ranger,warrior],1).map(a=>a.id)).toEqual(["warrior","ranger","mage"]);
  });
  it("selects only one eligible frontline guard and prefers the healthiest warrior",()=>{
    const fragile={...initializeCompanionResources({...base,id:"fragile",classId:"warrior",tile:near}),companionHp:15};
    const healthy={...initializeCompanionResources({...base,id:"healthy",classId:"warrior",tile:near}),companionHp:100};
    const far={...healthy,id:"far",tile:{col:1,row:1}};
    expect(selectCompanionGuard([fragile,far,healthy],playerTile)?.id).toBe("healthy");
    expect(selectCompanionGuard([fragile,far],playerTile)?.id).toBe("fragile");
  });
  it("prioritizes a defensive warrior as the frontline guard over a healthier aggressive warrior",()=>{
    const defensive={...initializeCompanionResources({...base,id:"defensive",classId:"warrior",tile:near,combatTactic:"defensive"}),companionHp:35};
    const aggressive={...initializeCompanionResources({...base,id:"aggressive",classId:"warrior",tile:near,combatTactic:"aggressive"}),companionHp:110};
    expect(selectCompanionGuard([aggressive,defensive],playerTile)?.id).toBe("defensive");
  });
  it("revives a companion when the 15-minute world tick passes the deadline",()=>{
    const downed={...initializeCompanionResources({...base,classId:"warrior"}),companionHp:0,companionMp:0,companionDownUntilMinute:130};
    const revived=recoverCompanionResources(downed,135);
    expect(revived.companionHp).toBe(30);
    expect(revived.companionDownUntilMinute).toBeUndefined();
  });
  it("applies a living companion recovery tick only once for the same world minute",()=>{
    const recovering={...initializeCompanionResources({...base,classId:"mage",activity:"rest"}),companionHp:20,companionMp:10};
    const once=recoverCompanionResources(recovering,615);
    const twice=recoverCompanionResources(once,615);
    expect(once.companionHp).toBe(22);
    expect(once.companionMp).toBe(14);
    expect(twice).toBe(once);
    expect(recoverCompanionResources(once,630).companionHp).toBe(24);
  });
  it("does not apply a second recovery tick immediately after reviving",()=>{
    const downed={...initializeCompanionResources({...base,classId:"warrior",activity:"rest"}),companionHp:0,companionMp:0,companionDownUntilMinute:630};
    const revived=recoverCompanionResources(downed,630);
    const retried=recoverCompanionResources(revived,630);
    expect(revived.companionHp).toBe(30);
    expect(revived.companionMp).toBe(6);
    expect(retried).toBe(revived);
  });
  it("validates the persisted recovery tick timestamp",()=>{
    const world=createAiWorld(0);
    world.agents[0]={...initializeCompanionResources(world.agents[0]),lastCompanionRecoveryMinute:1439};
    expect(isValidAiWorld(world)).toBe(true);
    world.agents[0]={...world.agents[0],lastCompanionRecoveryMinute:1440};
    expect(isValidAiWorld(world)).toBe(false);
  });
  it("knocks a warrior unconscious when guard damage depletes companion HP",()=>{
    const fragile={...initializeCompanionResources({...base,classId:"warrior"}),companionHp:5};
    const result=resolveCompanionGuard(fragile,{...player,hp:90},20,near,playerTile,100);
    expect(result.agent.companionHp).toBe(0);
    expect(result.agent.companionDownUntilMinute).toBe(130);
    expect(result.player.hp).toBe(75);
    expect(resolveCompanionOffense(result.agent,player,monster,near,playerTile,monsterTile,110).kind).toBe("none");
  });
  it("keeps a downed companion unconscious until the recovery deadline, then revives partially",()=>{
    const downed={...initializeCompanionResources({...base,classId:"warrior"}),companionHp:0,companionMp:0,companionDownUntilMinute:130};
    const beforeDeadline=recoverCompanionResources(downed,115);
    expect(beforeDeadline.companionHp).toBe(0);
    expect(beforeDeadline.companionDownUntilMinute).toBe(130);
    expect(beforeDeadline.lastCompanionRecoveryMinute).toBe(115);
    const revived=recoverCompanionResources(downed,130);
    expect(revived.companionHp).toBe(30);
    expect(revived.companionMp).toBe(6);
    expect(revived.companionDownUntilMinute).toBeUndefined();
    expect(revived.memories?.at(-1)).toContain("恢復意識");
  });
  it("supports recovery deadlines that cross midnight",()=>{
    const downed={...initializeCompanionResources({...base,classId:"ranger"}),companionHp:0,companionDownUntilMinute:10};
    expect(recoverCompanionResources(downed,1435).companionHp).toBe(0);
    expect(recoverCompanionResources(downed,10).companionHp).toBe(23);
  });
  it("recovers HP and MP during rest ticks without duplicating per-minute stamina recovery",()=>{
    const recovering={...initializeCompanionResources({...base,classId:"ranger",stamina:30,activity:"rest"}),companionHp:20,companionMp:10};
    const result=recoverCompanionResources(recovering,600);
    expect(result.companionHp).toBe(22);
    expect(result.companionMp).toBe(14);
    expect(result.stamina).toBe(30);
  });
  it("restores a small amount of stamina when a downed companion revives",()=>{
    const downed={...initializeCompanionResources({...base,classId:"warrior",stamina:12}),companionHp:0,companionMp:0,companionDownUntilMinute:130};
    const revived=recoverCompanionResources(downed,130);
    expect(revived.companionHp).toBe(30);
    expect(revived.stamina).toBe(22);
    expect(revived.companionDownUntilMinute).toBeUndefined();
  });
  it("does not regenerate living companion resources while hunting or socializing",()=>{
    for(const activity of ["hunt","social","explore"] as const){
      const active={...initializeCompanionResources({...base,classId:"mage",activity,stamina:30}),companionHp:20,companionMp:10};
      const result=recoverCompanionResources(active,600);
      expect(result.companionHp).toBe(20);
      expect(result.companionMp).toBe(10);
      expect(result.lastCompanionRecoveryMinute).toBe(600);
    }
  });
  it("keeps downed companions eligible for scheduled revival regardless of current activity",()=>{
    const downed={...initializeCompanionResources({...base,classId:"warrior",activity:"social",stamina:12}),companionHp:0,companionMp:0,companionDownUntilMinute:130};
    const revived=recoverCompanionResources(downed,130);
    expect(revived.companionHp).toBe(30);
    expect(revived.stamina).toBe(22);
    expect(revived.companionDownUntilMinute).toBeUndefined();
  });
  it("recovers companion HP and MP during world rest ticks",()=>{
    const recovering=recoverCompanionResources({...initializeCompanionResources({...base,classId:"mage",activity:"rest"}),companionHp:20,companionMp:10});
    expect(recovering.companionHp).toBe(22);
    expect(recovering.companionMp).toBe(14);
  });
  it("validates companion combat values in persisted AI state",()=>{
    const world=createAiWorld(0);
    world.agents[0]={...initializeCompanionResources({...world.agents[0],classId:"mage"}),companionHp:76,companionMp:90};
    expect(isValidAiWorld(world)).toBe(true);
    world.agents[0]={...world.agents[0],companionHp:0,companionDownUntilMinute:120};
    expect(isValidAiWorld(world)).toBe(true);
    world.agents[0]={...world.agents[0],companionDownUntilMinute:1440};
    expect(isValidAiWorld(world)).toBe(false);
    world.agents[0]={...world.agents[0],companionDownUntilMinute:undefined,companionHp:999};
    expect(isValidAiWorld(world)).toBe(false);
  });
});
