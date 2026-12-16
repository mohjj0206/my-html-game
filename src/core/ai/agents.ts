import type { TilePoint } from "../world/map";
import { findPath } from "../world/pathfinding";
import { isWalkable } from "../world/map";
import { isForestWalkable, FOREST_START } from "../world/forest";
import { resolveAgentHunt } from "./adventures";
import { assignHuntingParties, resolveReadyPartyHunts } from "./adventures";
import { resolveAiSupportRequests, resolveSocialInteractions } from "./social";
import { canJoinCompanionHunt, companionMaxHp, companionMaxMp, recoverCompanionResources } from "./companionCombat";
import { isValidCompanionEquipment } from "./companionEquipment";
import { getWeatherActivityModifier, getWorldWeather } from "../world/weather";

export type AgentClass = "warrior" | "mage" | "ranger";
export type AgentActivity = "rest" | "gather" | "explore" | "hunt" | "return" | "social";
export type AgentState = "idle" | "traveling" | "working" | "resting" | "returning";
export interface AgentDefinition {
  id:string; name:string; classId:AgentClass; persona:string; home:"village"|"forest";
  preferred:AgentActivity[]; start:TilePoint; color:number;
}
export interface Agent {
  id:string; name:string; classId:AgentClass; persona:string; home:"village"|"forest";
  preferred:AgentActivity[]; tile:TilePoint; zone:"village"|"forest"; activity:AgentActivity;
  state:AgentState; stamina:number; morale:number; supplies:number; completedHunts:number; lastActionAt:number;
  color?:number; adventureWins?:number; adventureLevel?:number; lastHuntMinute?:number;
  adventureXp?:number; adventureGold?:number; adventureLoot?:string[]; lastHuntSummary?:string; lastHuntWon?:boolean; lastHuntEvents?:string[]; partyId?:string|null;
  equipment?:{weapon:string|null;armor:string|null};
  combatTactic?:"balanced"|"aggressive"|"defensive";
  memories?:string[]; relationships?:Record<string,number>; lastSocialMinute?:number; lastDialogue?:string; lastPlayerInteractionMinute?:number; lastSupportMinute?:number; lastPlayerInviteMinute?:number; companionHp?:number; companionMp?:number; companionDownUntilMinute?:number; lastCompanionActionMinute?:number; lastCompanionSkillMinute?:number; lastCompanionRecoveryMinute?:number;
}
export interface AiWorldState {version:1;worldMinute:number;lastSimulatedAt:number;agents:Agent[];}
export interface AgentDecision {activity:AgentActivity;score:number;reason:string;}
export const AI_AGENT_DEFINITIONS:AgentDefinition[]=[
{id:"aria",name:"艾莉亞",classId:"ranger",persona:"謹慎的森林巡察者",home:"village",preferred:["explore","hunt","return"],start:{col:6,row:7},color:0x8dbb83},
{id:"borin",name:"波林",classId:"warrior",persona:"重視承諾的盾衛",home:"village",preferred:["hunt","social","rest"],start:{col:11,row:10},color:0xb88b68},
{id:"celeste",name:"瑟蕾絲",classId:"mage",persona:"好奇的古代文字研究者",home:"village",preferred:["explore","gather","rest"],start:{col:6,row:11},color:0x9b91c8},
{id:"darin",name:"達林",classId:"warrior",persona:"熱心的新人教官",home:"village",preferred:["social","hunt","rest"],start:{col:15,row:7},color:0xc49b73},
{id:"elin",name:"艾琳",classId:"ranger",persona:"喜歡獨處的草藥採集者",home:"forest",preferred:["gather","explore","return"],start:{col:8,row:8},color:0x9abf91},
{id:"fen",name:"芬恩",classId:"mage",persona:"追尋星象的旅法師",home:"village",preferred:["explore","social","rest"],start:{col:11,row:12},color:0x9da8d1},
{id:"garr",name:"葛爾",classId:"warrior",persona:"沉默寡言的獵人",home:"forest",preferred:["hunt","gather","return"],start:{col:12,row:10},color:0xa98b72},
{id:"hilda",name:"希爾妲",classId:"ranger",persona:"樂觀的地圖繪製者",home:"village",preferred:["explore","social","gather"],start:{col:5,row:9},color:0xc49b9b},
{id:"ivar",name:"伊瓦",classId:"warrior",persona:"守序的巡邏兵",home:"village",preferred:["hunt","return","rest"],start:{col:14,row:12},color:0x9cae9c},
{id:"juna",name:"朱娜",classId:"mage",persona:"熱衷研究魔物生態",home:"forest",preferred:["gather","hunt","explore"],start:{col:10,row:11},color:0xb6a0cf}
];
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const labels:Record<AgentActivity,string>={rest:"休息",gather:"採集",explore:"探索",hunt:"狩獵",return:"返回",social:"交流"};
const ACTION_INTERVAL=15;
const HUNT_COOLDOWN=45;
const keyOf=(p:TilePoint)=>`${p.col},${p.row}`;
function scheduleBias(a:AgentActivity,m:number):number{
 const h=Math.floor((m%1440)/60);
 if(a==="rest")return h<6||h>=22?42:h>=12&&h<14?18:0;
 if(a==="social")return h>=7&&h<9||h>=18&&h<21?24:0;
 if(a==="gather")return h>=6&&h<10?24:h>=14&&h<17?12:0;
 if(a==="explore")return h>=8&&h<17?22:0;
 if(a==="hunt")return h>=9&&h<18?24:0;
 return h>=17&&h<22?34:0;
}
export function createAiWorld(now=Date.now()):AiWorldState{
 return {version:1,worldMinute:480,lastSimulatedAt:now,agents:AI_AGENT_DEFINITIONS.map(d=>({...d,tile:{...d.start},zone:d.home,activity:"social",state:"idle",stamina:80,morale:70,supplies:3,completedHunts:0,lastActionAt:480,adventureWins:0,adventureLevel:1,adventureXp:0,adventureGold:0,adventureLoot:[],partyId:null,memories:[],relationships:{}}))};
}
export function chooseAgentActivity(agent:Agent,minute:number):AgentDecision{
 if(agent.companionHp!==undefined&&agent.companionHp<=0)return {activity:"rest",score:Number.POSITIVE_INFINITY,reason:"昏迷休整"};
 if((agent.companionHp!==undefined||agent.companionMp!==undefined)&&!canJoinCompanionHunt(agent))return {activity:"rest",score:Number.POSITIVE_INFINITY,reason:"戰後資源不足，休整至可安全冒險"};
 const options:AgentActivity[]=["rest","gather","explore","hunt","return","social"];
 const scored=options.map((activity,index)=>{
  let score=scheduleBias(activity,minute);
  score+=getWeatherActivityModifier(activity,getWorldWeather(minute).kind);
  if(agent.preferred.includes(activity))score+=18-agent.preferred.indexOf(activity)*5;
  if(activity==="rest")score+=(100-agent.stamina)*0.9;
  // Companions with depleted combat resources should pause dangerous activities and recover.
  if(activity==="rest"&&agent.companionHp!==undefined){
   const hpRatio=agent.companionHp/companionMaxHp(agent);
   score+=agent.companionHp<=0?160:(1-hpRatio)*120;
  }
  if(activity==="rest"&&agent.classId==="mage"&&agent.companionMp!==undefined){
   const mpRatio=agent.companionMp/companionMaxMp(agent);
   score+=(1-mpRatio)*90;
  }
  if(activity==="social")score+=(100-agent.morale)*0.35;
  if(activity==="gather")score+=(3-agent.supplies)*13;
  if(activity==="hunt")score+=agent.stamina>35?12:-25;
  if(activity==="explore")score+=agent.stamina>25?8:-20;
  if(activity==="return"&&agent.zone==="forest")score+=minute%1440>=1020?45:0;
  if(activity==="return"&&agent.zone==="village")score-=100;
  return {activity,score,index};
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
 const winner=scored[0];
 const reason=winner.activity==="rest"?"恢復體力":winner.activity==="hunt"?"尋找狩獵目標":winner.activity==="gather"?"收集野外資源":winner.activity==="explore"?"探索未知區域":winner.activity==="return"?"日程結束，返回安全區":"與其他居民交流";
 return {activity:winner.activity,score:winner.score,reason};
}
function targetFor(agent:Agent,activity:AgentActivity):{zone:"village"|"forest";tile:TilePoint}{
 if(activity==="return"||activity==="rest"||activity==="social"){
  return agent.home==="forest"?{zone:"forest",tile:AI_AGENT_DEFINITIONS.find(d=>d.id===agent.id)?.start??FOREST_START}:{zone:"village",tile:{col:10,row:8}};
 }
 if(activity==="gather")return {zone:"forest",tile:{col:9+(agent.id.length%3),row:9}};
 if(activity==="explore")return {zone:"forest",tile:{col:8+(agent.id.length%5),row:7+(agent.id.length%5)}};
 const partySeed = agent.partyId ? [...agent.partyId].reduce((sum, char) => sum + char.charCodeAt(0), 0) : agent.completedHunts * 7;
 const leaderCol=10+(partySeed%4), leaderRow=8+(Math.floor(partySeed/4)%5);
 const members=agent.partyId?agent.partyId.split("-").slice(1).sort():[];
 const isFollower=members.length===2&&agent.id===members[1];
 return {zone:"forest",tile:{col:leaderCol+(isFollower?1:0),row:leaderRow}};
}
export function partyFormationTarget(agent:Agent,agents:readonly Agent[]):TilePoint|null{
 if(!agent.partyId)return null;
 const members=agent.partyId.split("-").slice(1);
 if(members.length!==2||agent.id!==members[1])return null;
 const leader=agents.find(other=>other.id===members[0]&&other.partyId===agent.partyId&&other.zone==="forest");
 if(!leader)return null;
 const occupied=new Set(agents.filter(other=>other.id!==agent.id&&other.zone==="forest").map(other=>keyOf(other.tile)));
 const candidates:TilePoint[]=[
  {col:leader.tile.col+1,row:leader.tile.row},
  {col:leader.tile.col-1,row:leader.tile.row},
  {col:leader.tile.col,row:leader.tile.row+1},
  {col:leader.tile.col,row:leader.tile.row-1}
 ];
 return candidates.find(tile=>isForestWalkable(tile.col,tile.row)&&!occupied.has(keyOf(tile)))??null;
}
function moveAgent(agent:Agent,activity:AgentActivity,all:readonly Agent[]):Agent{
 const formation=activity==="hunt"?partyFormationTarget(agent,all):null;
 const target=formation?{zone:"forest" as const,tile:formation}:targetFor(agent,activity);
 const next={...agent,tile:{...agent.tile},preferred:[...agent.preferred]};
 if(next.zone!==target.zone){
  next.zone=target.zone;
  next.tile=target.zone==="forest"?{...FOREST_START}:{col:10,row:8};
  next.state=activity==="return"?"returning":"traveling";
  return next;
 }
 if(keyOf(next.tile)===keyOf(target.tile))return next;
 const blocked=new Set(all.filter(other=>other.id!==agent.id&&other.zone===agent.zone).map(other=>keyOf(other.tile)));
 const walkable=agent.zone==="forest"?isForestWalkable:isWalkable;
 const path=findPath(next.tile,target.tile,walkable,blocked);
 if(path.length>0){
  next.tile={...path[0]};
  next.state=activity==="return"?"returning":"traveling";
 }
 return next;
}
function applyActivity(agent:Agent,a:AgentActivity,m:number,all:readonly Agent[]):Agent{
 if(agent.companionHp!==undefined&&agent.companionHp<=0)return {...agent,activity:"rest",state:"resting",partyId:null};
 let n=moveAgent(agent,a,all);
 n.activity=a;
 if(a==="rest"){n.stamina=clamp(n.stamina+2,0,100);n.state="resting";}
 if(a==="gather"&&m%15===0){n.supplies=clamp(n.supplies+1,0,9);n.stamina=clamp(n.stamina-2,0,100);n.state="working";}
 if(a==="explore"){if(m%5===0)n.stamina=clamp(n.stamina-1,0,100);if(n.state!=="traveling")n.state="working";}
 if(a==="hunt"){
  n.state="working";
  if (n.partyId) return n;
  const elapsed=agent.lastHuntMinute===undefined?HUNT_COOLDOWN:(m-agent.lastHuntMinute+1440)%1440;
  if(elapsed>=HUNT_COOLDOWN&&keyOf(n.tile)===keyOf(targetFor(n,"hunt").tile)){
   const result=resolveAgentHunt(n,agent.completedHunts%3===2?"wolf":"slime",`${m}:${agent.completedHunts}:${agent.id}`);
   n={...result.agent,lastHuntMinute:m,lastHuntSummary:result.summary,lastHuntWon:result.won};
  }
 }
 if(a==="social"&&m%15===0){n.stamina=clamp(n.stamina-1,0,100);n.morale=clamp(n.morale+2,0,100);n.state="working";}
 return n;
}
export function stepAiWorld(world:AiWorldState,minutes=1):AiWorldState{
 const count=clamp(Math.floor(minutes),0,720);
 let next:AiWorldState={...world,agents:world.agents.map(a=>({...a,lastActionAt:a.lastActionAt>=1440?world.worldMinute:a.lastActionAt,tile:{...a.tile},preferred:[...a.preferred],adventureLoot:[...(a.adventureLoot??[])],memories:[...(a.memories??[])],relationships:{...(a.relationships??{})}}))};
 for(let i=0;i<count;i++){
  next.worldMinute=(next.worldMinute+1)%1440;
  const current=next.agents;
  next.agents=current.map(agent=>{
   const elapsed=(next.worldMinute-agent.lastActionAt+1440)%1440;
   const decision=elapsed>=ACTION_INTERVAL?chooseAgentActivity(agent,next.worldMinute).activity:agent.activity;
   const chosen=decision!==agent.activity?{...agent,activity:decision,lastActionAt:next.worldMinute}:elapsed>=ACTION_INTERVAL?{...agent,lastActionAt:next.worldMinute}:agent;
   return applyActivity(chosen,decision,next.worldMinute,current);
  });
  next.agents=assignHuntingParties(next.agents);
  next.agents=resolveReadyPartyHunts(next.agents,next.worldMinute);
  // Check unconscious companions every simulated minute so the 30-minute
  // revival deadline is honored exactly; living HP/MP regeneration stays on
  // the existing 15-minute cadence.
  next.agents=next.agents.map(agent=>{
   const isDowned=agent.companionHp!==undefined&&agent.companionHp<=0;
   const isResourceTick=next.worldMinute%15===0&&(agent.companionHp!==undefined||agent.companionMp!==undefined);
   return isDowned||isResourceTick?recoverCompanionResources(agent,next.worldMinute):agent;
  });
  if(next.worldMinute%15===0){
   const supported=resolveAiSupportRequests(next.agents,next.worldMinute);
   if(supported)next.agents=supported;
  }
  if(next.worldMinute%15===0){
   const social=resolveSocialInteractions(next.agents,next.worldMinute);
   if(social)next.agents=social.agents;
  }
 }
 return next;
}
export const ACTIVE_WORLD_MINUTE_MS=5000;
export const MAX_ACTIVE_CATCHUP_MINUTES=480;
/** Catch up bounded world time after a backgrounded/suspended browser tab. */
export function advanceAiWorldByElapsedTime(world:AiWorldState,now=Date.now(),minuteDurationMs=ACTIVE_WORLD_MINUTE_MS,maxMinutes=MAX_ACTIVE_CATCHUP_MINUTES):AiWorldState{
 if(!Number.isFinite(now)||!Number.isFinite(world.lastSimulatedAt)||now<=world.lastSimulatedAt)return world;
 const interval=Number.isFinite(minuteDurationMs)&&minuteDurationMs>0?minuteDurationMs:ACTIVE_WORLD_MINUTE_MS;
 const limit=clamp(Number.isFinite(maxMinutes)?Math.floor(maxMinutes):MAX_ACTIVE_CATCHUP_MINUTES,0,720);
 const elapsedMinutes=Math.min(limit,Math.floor((now-world.lastSimulatedAt)/interval));
 if(elapsedMinutes<=0)return world;
 return {...stepAiWorld(world,elapsedMinutes),lastSimulatedAt:now};
}
export function settleAiOffline(world:AiWorldState,now=Date.now(),maxOfflineMs=8*60*60*1000):AiWorldState{
 // A clock rollback must never rewind the persisted simulation timestamp.
 if(!Number.isFinite(now)||!Number.isFinite(world.lastSimulatedAt)||now<=world.lastSimulatedAt)return world;
 const offlineLimit=Number.isFinite(maxOfflineMs)&&maxOfflineMs>0?maxOfflineMs:8*60*60*1000;
 const elapsed=Math.min(now-world.lastSimulatedAt,offlineLimit);
 const minutes=Math.min(480,Math.floor(elapsed/60000));
 const settled=minutes>0?stepAiWorld(world,minutes):world;
 // Consume the full elapsed wall time, including time beyond the cap, so the
 // same offline interval cannot be granted again on the next load.
 return {...settled,lastSimulatedAt:now};
}
export function agentActivityLabel(activity:AgentActivity):string{return labels[activity];}
export function isValidAiWorld(value:unknown):value is AiWorldState{
 if(!value||typeof value!=="object")return false;
 const v=value as Partial<AiWorldState>;
 return v.version===1&&Number.isInteger(v.worldMinute)&&v.worldMinute!>=0&&v.worldMinute!<1440&&
  typeof v.lastSimulatedAt==="number"&&Number.isFinite(v.lastSimulatedAt)&&Array.isArray(v.agents)&&v.agents.length===10&&
  new Set(v.agents.map(a=>a?.id)).size===10&&
  v.agents.every(a=>!!a&&typeof a.id==="string"&&AI_AGENT_DEFINITIONS.some(d=>d.id===a.id)&&typeof a.name==="string"&&
   ["warrior","mage","ranger"].includes(a.classId)&&["village","forest"].includes(a.zone)&&
   ["rest","gather","explore","hunt","return","social"].includes(a.activity)&&
   ["idle","traveling","working","resting","returning"].includes(a.state)&&
   Number.isFinite(a.stamina)&&a.stamina>=0&&a.stamina<=100&&Number.isFinite(a.morale)&&a.morale>=0&&a.morale<=100&&
   Number.isInteger(a.supplies)&&a.supplies>=0&&a.supplies<=9&&Number.isInteger(a.completedHunts)&&a.completedHunts>=0&&
   Number.isFinite(a.lastActionAt)&&a.lastActionAt>=0&&Number.isInteger(a.tile?.col)&&Number.isInteger(a.tile?.row)&&
   (a.lastHuntMinute===undefined||Number.isInteger(a.lastHuntMinute)&&a.lastHuntMinute>=0&&a.lastHuntMinute<1440)&&
   (a.adventureWins===undefined||Number.isInteger(a.adventureWins)&&a.adventureWins>=0)&&
   (a.adventureLevel===undefined||Number.isInteger(a.adventureLevel)&&a.adventureLevel>=1)&&
   (a.adventureXp===undefined||Number.isInteger(a.adventureXp)&&a.adventureXp>=0)&&
   (a.adventureGold===undefined||Number.isInteger(a.adventureGold)&&a.adventureGold>=0)&&
   (a.adventureLoot===undefined||Array.isArray(a.adventureLoot)&&a.adventureLoot.every(item=>typeof item==="string"))&&
   (a.lastHuntSummary===undefined||typeof a.lastHuntSummary==="string")&&
   (a.lastHuntEvents===undefined||Array.isArray(a.lastHuntEvents)&&a.lastHuntEvents.length<=30&&a.lastHuntEvents.every(item=>typeof item==="string"))&&
   (a.lastHuntWon===undefined||typeof a.lastHuntWon==="boolean")&&
   (a.partyId===undefined||a.partyId===null||typeof a.partyId==="string")&&
   (a.memories===undefined||Array.isArray(a.memories)&&a.memories.length<=12&&a.memories.every(item=>typeof item==="string"))&&
   (a.relationships===undefined||!!a.relationships&&typeof a.relationships==="object"&&!Array.isArray(a.relationships)&&Object.entries(a.relationships).every(([id,score])=>(id==="player"||AI_AGENT_DEFINITIONS.some(d=>d.id===id))&&typeof score==="number"&&Number.isInteger(score)&&score>=-100&&score<=100))&&
   (a.lastSocialMinute===undefined||Number.isInteger(a.lastSocialMinute)&&a.lastSocialMinute>=0&&a.lastSocialMinute<1440)&&
   (a.lastDialogue===undefined||typeof a.lastDialogue==="string")&&
   (a.lastPlayerInteractionMinute===undefined||Number.isInteger(a.lastPlayerInteractionMinute)&&a.lastPlayerInteractionMinute>=0&&a.lastPlayerInteractionMinute<1440)&&
   (a.lastSupportMinute===undefined||Number.isInteger(a.lastSupportMinute)&&a.lastSupportMinute>=0&&a.lastSupportMinute<1440)&&
   (a.lastPlayerInviteMinute===undefined||Number.isInteger(a.lastPlayerInviteMinute)&&a.lastPlayerInviteMinute>=0&&a.lastPlayerInviteMinute<1440)&&
   (a.companionHp===undefined||Number.isFinite(a.companionHp)&&a.companionHp>=0&&a.companionHp<=companionMaxHp(a))&&
   (a.companionMp===undefined||Number.isFinite(a.companionMp)&&a.companionMp>=0&&a.companionMp<=companionMaxMp(a))&&
   (a.companionDownUntilMinute===undefined||Number.isInteger(a.companionDownUntilMinute)&&a.companionDownUntilMinute>=0&&a.companionDownUntilMinute<1440)&&
   (a.lastCompanionActionMinute===undefined||Number.isInteger(a.lastCompanionActionMinute)&&a.lastCompanionActionMinute>=0&&a.lastCompanionActionMinute<1440)&&
   (a.lastCompanionSkillMinute===undefined||Number.isInteger(a.lastCompanionSkillMinute)&&a.lastCompanionSkillMinute>=0&&a.lastCompanionSkillMinute<1440)&&
   (a.lastCompanionRecoveryMinute===undefined||Number.isInteger(a.lastCompanionRecoveryMinute)&&a.lastCompanionRecoveryMinute>=0&&a.lastCompanionRecoveryMinute<1440)&&
   (a.combatTactic===undefined||["balanced","aggressive","defensive"].includes(a.combatTactic))&&
   (a.equipment===undefined||isValidCompanionEquipment(a.equipment)));
}
