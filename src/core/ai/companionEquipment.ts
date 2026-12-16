import type { Agent } from "./agents";
import { ITEMS, type EquipmentSlot } from "../inventory/items";

export interface CompanionEquipmentBonuses { attack:number; defense:number; }
export interface EquipCompanionResult { agent:Agent; playerInventory:string[]; success:boolean; message:string; }

export function companionEquipmentBonuses(agent:Pick<Agent,"equipment">):CompanionEquipmentBonuses {
  const weapon=agent.equipment?.weapon?ITEMS[agent.equipment.weapon]:undefined;
  const armor=agent.equipment?.armor?ITEMS[agent.equipment.armor]:undefined;
  return {
    attack:weapon?.kind==="equipment"&&weapon.slot==="weapon"?weapon.attackBonus:0,
    defense:armor?.kind==="equipment"&&armor.slot==="armor"?armor.defenseBonus:0
  };
}

export function isValidCompanionEquipment(value:unknown):boolean {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const equipment=value as Record<string,unknown>;
  if(!("weapon" in equipment)||!("armor" in equipment)||Object.keys(equipment).some(key=>key!=="weapon"&&key!=="armor"))return false;
  const valid=(slot:EquipmentSlot,name:unknown)=>name===null||
    typeof name==="string"&&ITEMS[name]?.kind==="equipment"&&ITEMS[name].slot===slot;
  return valid("weapon",equipment.weapon)&&valid("armor",equipment.armor);
}

export function equipCompanionItem(agent:Agent,playerInventory:readonly string[],itemName:string):EquipCompanionResult {
  const item=ITEMS[itemName];
  const fail=(message:string):EquipCompanionResult=>({agent,playerInventory:[...playerInventory],success:false,message});
  if(!item||item.kind!=="equipment")return fail("這件物品不是可裝備的武器或護甲。");
  if(!playerInventory.includes(itemName))return fail("背包中沒有這件裝備。");
  if(agent.equipment?.[item.slot]===itemName)return fail("隊友已經裝備這件物品。");
  const previous=agent.equipment?.[item.slot]??null;
  const nextInventory=playerInventory.filter((name,index)=>name!==itemName||index!==playerInventory.indexOf(itemName));
  if(previous)nextInventory.push(previous);
  const nextEquipment={weapon:agent.equipment?.weapon??null,armor:agent.equipment?.armor??null,[item.slot]:itemName};
  return {agent:{...agent,equipment:nextEquipment},playerInventory:nextInventory,success:true,
    message:previous?agent.name+" 裝備 "+itemName+"，原本的 "+previous+" 已放回你的背包。":agent.name+" 已裝備 "+itemName+"。"};
}
