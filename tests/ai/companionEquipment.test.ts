import {describe,expect,it} from "vitest";
import {createAiWorld,isValidAiWorld} from "../../src/core/ai/agents";
import {equipCompanionItem,companionEquipmentBonuses} from "../../src/core/ai/companionEquipment";
import {initializeCompanionResources,resolveCompanionGuard,resolveCompanionOffense} from "../../src/core/ai/companionCombat";
import {createCharacter} from "../../src/core/character/character";
import {createMonster} from "../../src/core/combat/monsters";

describe("companion equipment",()=>{
 const base=createAiWorld(0).agents[0];
 const player=createCharacter("warrior");
 const near={col:10,row:8},playerTile={col:10,row:9},monsterTile={col:11,row:8};
 it("transfers a weapon from player inventory and applies its attack bonus",()=>{
  const result=equipCompanionItem(base,["鐵劍","治療藥水"],"鐵劍");
  expect(result.success).toBe(true);
  expect(result.playerInventory).toEqual(["治療藥水"]);
  expect(result.agent.equipment?.weapon).toBe("鐵劍");
  expect(companionEquipmentBonuses(result.agent)).toEqual({attack:4,defense:0});
  const bare=resolveCompanionOffense(initializeCompanionResources({...base,classId:"warrior"}),player,createMonster("slime"),near,playerTile,monsterTile,500);
  const armed=resolveCompanionOffense(initializeCompanionResources({...result.agent,classId:"warrior"}),player,createMonster("slime"),near,playerTile,monsterTile,500);
  expect(armed.amount).toBe(bare.amount+4);
 });
 it("returns replaced equipment to the player's inventory",()=>{
  const source={...base,equipment:{weapon:"木弓",armor:null}};
  const result=equipCompanionItem(source,["鐵劍"],"鐵劍");
  expect(result.agent.equipment?.weapon).toBe("鐵劍");
  expect(result.playerInventory).toEqual(["木弓"]);
 });
 it("applies armor mitigation to damage intercepted by a warrior",()=>{
  const warrior=initializeCompanionResources({...base,classId:"warrior",equipment:{weapon:null,armor:"皮革護甲"}});
  const result=resolveCompanionGuard(warrior,{...player,hp:90},20,near,playerTile,100);
  expect(result.prevented).toBe(8);
  expect(result.agent.companionHp).toBe(115);
  expect(result.player.hp).toBe(78);
 });
 it("rejects non-equipment, missing items and duplicate equipped items without mutation",()=>{
  expect(equipCompanionItem(base,["治療藥水"],"治療藥水").success).toBe(false);
  expect(equipCompanionItem(base,[],"鐵劍").success).toBe(false);
  const equipped={...base,equipment:{weapon:"鐵劍",armor:null}};
  expect(equipCompanionItem(equipped,["鐵劍"],"鐵劍").success).toBe(false);
 });
 it("validates equipped item names and slot compatibility while keeping old saves valid",()=>{
  const world=createAiWorld(0);
  expect(isValidAiWorld(world)).toBe(true);
  world.agents[0]={...world.agents[0],equipment:{weapon:"鐵劍",armor:"皮革護甲"}};
  expect(isValidAiWorld(world)).toBe(true);
  world.agents[0]={...world.agents[0],equipment:{weapon:"皮革護甲",armor:null}};
  expect(isValidAiWorld(world)).toBe(false);
  world.agents[0]={...world.agents[0],equipment:{weapon:"不存在的裝備",armor:null}};
  expect(isValidAiWorld(world)).toBe(false);
 });
 it("keeps weapon and armor bonuses independent",()=>{
  const ranger={...base,classId:"ranger" as const,equipment:{weapon:"木弓",armor:"皮革護甲"}};
  expect(companionEquipmentBonuses(ranger)).toEqual({attack:2,defense:3});
 });
});
