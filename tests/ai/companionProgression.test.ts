import {describe,expect,it} from "vitest";
import {createAiWorld} from "../../src/core/ai/agents";
import {awardCompanionExperience,awardPartyExperience} from "../../src/core/ai/companionProgression";
import {companionMaxHp,companionMaxMp} from "../../src/core/ai/companionCombat";

describe("player party companion progression",()=>{
 const agents=createAiWorld(0).agents;
 it("awards XP without changing level before the threshold",()=>{
  const result=awardCompanionExperience({...agents[0],adventureLevel:1,adventureXp:0},40);
  expect(result.xpGained).toBe(40);
  expect(result.levelsGained).toBe(0);
  expect(result.agent.adventureXp).toBe(40);
  expect(result.agent.adventureLevel).toBe(1);
 });
 it("levels up with class growth and restores companion resources",()=>{
  const source={...agents[1],classId:"warrior" as const,adventureLevel:1,adventureXp:90,companionHp:12,companionMp:2};
  const result=awardCompanionExperience(source,20);
  expect(result.levelsGained).toBe(1);
  expect(result.agent.adventureLevel).toBe(2);
  expect(result.agent.adventureXp).toBe(110);
  expect(result.agent.companionHp).toBe(132);
  expect(result.agent.companionMp).toBe(36);
 });
 it("uses class-appropriate maximum HP and MP at each level",()=>{
  expect(companionMaxHp({...agents[0],classId:"mage",adventureLevel:3})).toBe(100);
  expect(companionMaxMp({...agents[0],classId:"mage",adventureLevel:3})).toBe(102);
  expect(companionMaxHp({...agents[0],classId:"ranger",adventureLevel:2})).toBe(104);
 });
 it("splits party XP deterministically and preserves every member",()=>{
  const result=awardPartyExperience(agents.slice(0,4),["aria","borin","celeste"],10);
  expect(result.shares).toEqual({aria:4,borin:3,celeste:3});
  expect(result.agents.find(agent=>agent.id==="aria")?.adventureXp).toBe(4);
  expect(result.agents.find(agent=>agent.id==="borin")?.adventureXp).toBe(3);
  expect(result.agents.find(agent=>agent.id==="darin")?.adventureXp).toBe(0);
 });
 it("does not create XP or duplicate rewards for missing members or zero XP",()=>{
  const result=awardPartyExperience(agents,["unknown","aria","aria"],0);
  expect(result.shares).toEqual({});
  expect(result.agents.find(agent=>agent.id==="aria")?.adventureXp).toBe(0);
 });
 it("gives each party member a level-up from the same encounter when eligible",()=>{
  const party=agents.slice(0,2).map(agent=>({...agent,adventureLevel:1,adventureXp:95}));
  const result=awardPartyExperience(party,["aria","borin"],20);
  expect(result.levelUps).toHaveLength(2);
  expect(result.agents.every(agent=>agent.adventureLevel===2)).toBe(true);
 });
});
