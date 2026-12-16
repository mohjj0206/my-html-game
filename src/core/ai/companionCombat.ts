import type { Agent } from "./agents";
import type { Character } from "../character/character";
import type { MonsterState } from "../combat/monsters";
import type { TilePoint } from "../world/map";
import { companionEquipmentBonuses } from "./companionEquipment";

const distance=(a:TilePoint,b:TilePoint)=>Math.abs(a.col-b.col)+Math.abs(a.row-b.row);
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const baseHp=(classId:Agent["classId"])=>classId==="warrior"?120:classId==="mage"?76:92;
const baseMp=(classId:Agent["classId"])=>classId==="mage"?90:classId==="ranger"?55:30;
export const companionMaxHp=(agent:Pick<Agent,"classId"|"adventureLevel">)=>baseHp(agent.classId)+(Math.max(1,agent.adventureLevel??1)-1)*12;
export const companionMaxMp=(agent:Pick<Agent,"classId"|"adventureLevel">)=>baseMp(agent.classId)+(Math.max(1,agent.adventureLevel??1)-1)*6;

/** A recruited companion must recover before returning to dangerous hunts. */
export function canJoinCompanionHunt(agent:Agent):boolean {
  if(agent.companionHp===undefined&&agent.companionMp===undefined)return true;
  const hp=agent.companionHp??companionMaxHp(agent);
  const mp=agent.companionMp??companionMaxMp(agent);
  return hp>0&&hp/companionMaxHp(agent)>=0.55&&agent.stamina>=35&&
    (agent.classId!=="mage"||mp/companionMaxMp(agent)>=0.25);
}
const ready=(minute:number,last:number|undefined)=>last===undefined||((minute-last+1440)%1440)>=1;
const skillReady=(minute:number,last:number|undefined)=>last===undefined||((minute-last+1440)%1440)>=4;
export type CompanionCombatTactic="balanced"|"aggressive"|"defensive";
export const COMPANION_TACTICS:CompanionCombatTactic[]=["balanced","aggressive","defensive"];
export const companionTacticLabel=(tactic:CompanionCombatTactic|undefined)=>tactic==="aggressive"?"積極進攻":tactic==="defensive"?"防守保護":"均衡";
export function cycleCompanionTactic(agent:Agent):Agent{const current=COMPANION_TACTICS.indexOf(agent.combatTactic??"balanced");return {...agent,combatTactic:COMPANION_TACTICS[(current+1)%COMPANION_TACTICS.length]};}

export function initializeCompanionResources(agent:Agent):Agent {
  return {...agent,companionHp:Math.min(agent.companionHp??companionMaxHp(agent),companionMaxHp(agent)),companionMp:Math.min(agent.companionMp??companionMaxMp(agent),companionMaxMp(agent))};
}

export interface CompanionOffenseResult {agent:Agent;player:Character;monster:MonsterState;message:string|null;kind:"attack"|"heal"|"none";amount:number;}

/** Class-specific companion action: warrior melee, ranger shot, mage healing/arcane attack, or a no-mana staff strike. */
export function resolveCompanionOffense(source:Agent,player:Character,monster:MonsterState,companionTile:TilePoint,playerTile:TilePoint,monsterTile:TilePoint,minute:number):CompanionOffenseResult {
  const agent=initializeCompanionResources(source);
  const none=(message:string|null=null):CompanionOffenseResult=>({agent,player,monster,message,kind:"none",amount:0});
  if(monster.hp<=0||agent.companionHp!<=0||agent.stamina<1||!ready(minute,agent.lastCompanionActionMinute))return none();
  if(distance(companionTile,playerTile)>3||distance(companionTile,monsterTile)>(agent.classId==="ranger"?3:2))return none();
  const level=Math.max(1,agent.adventureLevel??1);
  const defense=monster.defense;
  if(agent.classId==="mage"&&player.hp<=Math.floor(player.maxHp*0.65)&&agent.companionMp!>=18&&skillReady(minute,agent.lastCompanionSkillMinute)){
    const healed=Math.min(26,player.maxHp-player.hp);
    if(healed>0)return {agent:{...agent,companionMp:agent.companionMp!-18,stamina:clamp(agent.stamina-1,0,100),lastCompanionActionMinute:minute,lastCompanionSkillMinute:minute,memories:[...(agent.memories??[]),"在戰鬥中施放治療術，替你恢復 "+healed+" HP。"].slice(-12)},
      player:{...player,hp:player.hp+healed},monster,message:agent.name+"施放治療術，恢復你 "+healed+" HP。",kind:"heal",amount:healed};
  }
  const mageOutOfMana=agent.classId==="mage"&&agent.companionMp!<12;
  const usesSkill=skillReady(minute,agent.lastCompanionSkillMinute)&&agent.stamina>=(agent.classId==="warrior"?8:agent.classId==="ranger"?6:2)&&(agent.classId!=="mage"||agent.companionMp!>=12);
  const raw=agent.classId==="mage"?(mageOutOfMana?5+level:10+level*2):agent.classId==="ranger"?9+level*2:11+level*2;
  const equipmentAttack=companionEquipmentBonuses(agent).attack;
  const tactic=agent.combatTactic??"balanced";
  const tacticMultiplier=tactic==="aggressive"?1.15:tactic==="defensive"?0.9:1;
  const damage=Math.max(1,Math.floor((raw*(usesSkill?(agent.classId==="warrior"?1.65:agent.classId==="ranger"?1.75:1.4):1)+equipmentAttack-defense*(agent.classId==="mage"?0.7:1))*tacticMultiplier));
  const mpCost=agent.classId==="mage"&&!mageOutOfMana?12:0;
  const staminaCost=mageOutOfMana?3:usesSkill?(agent.classId==="warrior"?8:agent.classId==="ranger"?6:2):(agent.classId==="warrior"?3:2);
  const nextMonster={...monster,hp:Math.max(0,monster.hp-damage)};
  const basicVerb=agent.classId==="warrior"?"重斬":agent.classId==="ranger"?"精準射擊":mageOutOfMana?"法杖敲擊":"奧術飛彈";
  const skillVerb=agent.classId==="warrior"?"旋風斬":agent.classId==="ranger"?"穿透箭":"強化奧術";
  const verb=usesSkill?skillVerb:basicVerb;
  const resourceNote=mageOutOfMana?"（魔力耗盡，改以法杖近身攻擊）":"";
  return {agent:{...agent,companionMp:agent.companionMp!-mpCost,stamina:clamp(agent.stamina-staminaCost,0,100),lastCompanionActionMinute:minute,...(usesSkill?{lastCompanionSkillMinute:minute}:{}),memories:[...(agent.memories??[]),"與你並肩作戰，施展"+verb+"造成 "+damage+" 傷害。"].slice(-12)},
    player,monster:nextMonster,message:agent.name+"使用「"+verb+"」"+resourceNote+"，造成 "+damage+" 點傷害。",kind:"attack",amount:damage};
}

export interface CompanionGuardResult {agent:Agent;player:Character;prevented:number;message:string|null;}

/** Warriors intercept part of an adjacent monster hit using their own persistent HP. */
export function resolveCompanionGuard(source:Agent,player:Character,incomingDamage:number,companionTile:TilePoint,playerTile:TilePoint,minute=0):CompanionGuardResult {
  const agent=initializeCompanionResources(source);
  if(incomingDamage<=0)return {agent,player,prevented:0,message:null};
  if(agent.classId!=="warrior"||agent.companionHp!<=0||agent.stamina<1||distance(companionTile,playerTile)>2)return {agent,player:{...player,hp:Math.max(0,player.hp-incomingDamage)},prevented:0,message:null};
  const interceptRatio=agent.combatTactic==="defensive"?0.55:agent.combatTactic==="aggressive"?0.25:0.4;
  const prevented=Math.min(Math.ceil(incomingDamage*interceptRatio),agent.companionHp!);
  if(prevented<=0)return {agent,player,prevented:0,message:null};
  const remaining=Math.max(0,incomingDamage-prevented);
  const armorReduction=companionEquipmentBonuses(agent).defense;
  const companionDamage=Math.max(0,prevented-armorReduction);
  const hp=Math.max(0,agent.companionHp!-companionDamage);
  const nextAgent={...agent,companionHp:hp,stamina:clamp(agent.stamina-1,0,100),
    ...(hp===0?{companionDownUntilMinute:(minute+30)%1440}:{}),
    memories:[...(agent.memories??[]),"替你擋下 "+prevented+" 點傷害"+(armorReduction>0?"，護甲減免 "+Math.min(armorReduction,prevented)+" 點":"")+"。"+(hp===0?"體力耗盡，陷入昏迷，需休整後才能歸隊。":"")].slice(-12)};
  return {agent:nextAgent,player:{...player,hp:Math.max(0,player.hp-remaining)},prevented,message:agent.name+"挺身擋下 "+prevented+" 點傷害"+(hp===0?"，隊友已無法繼續承受攻擊。":"。")};
}

export function recoverCompanionResources(agent:Agent,minute=0):Agent {
  if(agent.companionHp===undefined&&agent.companionMp===undefined)return agent;
  // A world recovery tick may be retried after a save/load or caller retry. Apply it once per game minute.
  if(agent.lastCompanionRecoveryMinute===minute)return agent;
  const hp=agent.companionHp??companionMaxHp(agent);
  const mp=agent.companionMp??companionMaxMp(agent);
  if(hp<=0){
    if(agent.companionDownUntilMinute===undefined)return {...agent,lastCompanionRecoveryMinute:minute};
    const overdue=(minute-agent.companionDownUntilMinute+1440)%1440;
    if(overdue>720)return {...agent,lastCompanionRecoveryMinute:minute};
    const revivedHp=Math.max(1,Math.ceil(companionMaxHp(agent)*0.25));
    const revivedMp=Math.ceil(companionMaxMp(agent)*0.2);
    const {companionDownUntilMinute:_,...standing}=agent;
    return {...standing,companionHp:revivedHp,companionMp:revivedMp,lastCompanionRecoveryMinute:minute,stamina:clamp(agent.stamina+10,0,100),
      memories:[...(agent.memories??[]),"休整 30 分鐘後恢復意識，生命、魔力與部分體力逐步恢復。"].slice(-12)};
  }
  // Living companions recover combat resources only while resting; active adventuring
  // must not grant passive healing or mana regeneration.
  if(agent.activity!=="rest")return {...agent,lastCompanionRecoveryMinute:minute};
  // Rest activity already restores stamina every simulated minute in applyActivity().
  // Keep this 15-minute recovery tick focused on HP/MP to avoid double-counting stamina.
  return {...agent,companionHp:clamp(hp+2,0,companionMaxHp(agent)),companionMp:clamp(mp+4,0,companionMaxMp(agent)),lastCompanionRecoveryMinute:minute};
}

/** Order party actions so emergency healing resolves before damage can end the encounter. */
export function orderCompanionsForAction(agents:readonly Agent[],playerHpRatio:number):Agent[]{
  const priority=(agent:Agent)=>{
    if(playerHpRatio<=0.65&&agent.classId==="mage")return 0;
    if(agent.classId==="warrior"&&agent.combatTactic==="defensive")return 1;
    if(agent.classId==="warrior")return 2;
    if(agent.classId==="ranger")return 3;
    return 4;
  };
  return [...agents].sort((a,b)=>priority(a)-priority(b)||a.id.localeCompare(b.id));
}

/** Pick one healthy frontline warrior; prefer the healthiest defender to avoid repeated knockouts. */
export function selectCompanionGuard(agents:readonly Agent[],playerTile:TilePoint):Agent|undefined{
  return agents.filter(agent=>agent.classId==="warrior"&&(agent.companionHp??0)>0&&agent.stamina>0&&distance(agent.tile,playerTile)<=2)
    .sort((a,b)=>(Number(b.combatTactic==="defensive")-Number(a.combatTactic==="defensive"))||((b.companionHp??0)/companionMaxHp(b))-((a.companionHp??0)/companionMaxHp(a))||b.stamina-a.stamina||a.id.localeCompare(b.id))[0];
}
