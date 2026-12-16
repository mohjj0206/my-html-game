import type { TilePoint } from "../world/map";
import { resolveAgentHunt } from "./adventures";
import { assignHuntingParties } from "./adventures";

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
  adventureWins?:number; adventureLevel?:number; lastHuntMinute?:number; adventureXp?:number; adventureGold?:number; adventureLoot?:string[]; partyId?:string|null;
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
 return {version:1,worldMinute:480,lastSimulatedAt:now,agents:AI_AGENT_DEFINITIONS.map(d=>({...d,tile:{...d.start},zone:d.home,activity:"social",state:"idle",stamina:80,morale:70,supplies:3,completedHunts:0,lastActionAt:now,adventureWins:0,adventureLevel:1,adventureXp:0,adventureGold:0,adventureLoot:[],partyId:null}))};
}
export function chooseAgentActivity(agent:Agent,minute:number):AgentDecision{
 const options:AgentActivity[]=["rest","gather","explore","hunt","return","social"];
 const scored=options.map((activity,index)=>{
  let score=scheduleBias(activity,minute);
  if(agent.preferred.includes(activity))score+=18-agent.preferred.indexOf(activity)*5;
  if(activity==="rest")score+=(100-agent.stamina)*0.9;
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
function applyActivity(agent:Agent,a:AgentActivity,m:number):Agent{
 const n:Agent={...agent,preferred:[...agent.preferred],tile:{...agent.tile},activity:a,lastActionAt:m};
 if(a==="rest"){n.stamina=clamp(n.stamina+12,0,100);n.state="resting";}
 if(a==="gather"){n.supplies=clamp(n.supplies+1,0,9);n.stamina=clamp(n.stamina-5,0,100);n.state="working";}
 if(a==="explore"){n.zone="forest";n.tile={col:8+(agent.completedHunts%5),row:8+(agent.completedHunts%4)};n.stamina=clamp(n.stamina-8,0,100);n.state="traveling";}
 if(a==="hunt"){
  n.zone="forest";n.tile={col:10+(agent.completedHunts%4),row:8+(agent.completedHunts%5)};n.state="working";
  const result=resolveAgentHunt(n,agent.completedHunts%3===2?"wolf":"slime",`${m}:${agent.completedHunts}:${agent.id}`);
  Object.assign(n,result.agent);
 }
 if(a==="return"){n.zone="village";n.tile=agent.home==="village"?{col:10,row:8}:{col:9,row:9};n.stamina=clamp(n.stamina+3,0,100);n.state="returning";}
 if(a==="social"){n.zone="village";n.stamina=clamp(n.stamina-2,0,100);n.morale=clamp(n.morale+8,0,100);n.state="working";}
 return n;
}
export function stepAiWorld(world:AiWorldState,minutes=1):AiWorldState{
 const count=clamp(Math.floor(minutes),0,720);
 let next:AiWorldState={...world,agents:world.agents.map(a=>({...a,tile:{...a.tile},preferred:[...a.preferred],adventureLoot:[...(a.adventureLoot??[])]}))};
 for(let i=0;i<count;i++){
  next.worldMinute=(next.worldMinute+1)%1440;
  next.agents=next.agents.map(a=>applyActivity(a,chooseAgentActivity(a,next.worldMinute).activity,next.worldMinute));
  next.agents=assignHuntingParties(next.agents);
 }
 return next;
}
export function settleAiOffline(world:AiWorldState,now=Date.now(),maxOfflineMs=8*60*60*1000):AiWorldState{
 const elapsed=clamp(now-world.lastSimulatedAt,0,maxOfflineMs);
 const settled=stepAiWorld(world,Math.min(480,Math.floor(elapsed/60000)));
 return {...settled,lastSimulatedAt:now};
}
export function agentActivityLabel(activity:AgentActivity):string{return labels[activity];}
export function isValidAiWorld(value:unknown):value is AiWorldState{
 if(!value||typeof value!=="object")return false;
 const v=value as Partial<AiWorldState>;
 return v.version===1&&Number.isInteger(v.worldMinute)&&v.worldMinute!>=0&&v.worldMinute!<1440&&
  typeof v.lastSimulatedAt==="number"&&Number.isFinite(v.lastSimulatedAt)&&Array.isArray(v.agents)&&v.agents.length===10&&
  v.agents.every(a=>!!a&&typeof a.id==="string"&&AI_AGENT_DEFINITIONS.some(d=>d.id===a.id)&&typeof a.name==="string"&&
   ["warrior","mage","ranger"].includes(a.classId)&&["village","forest"].includes(a.zone)&&
   ["rest","gather","explore","hunt","return","social"].includes(a.activity)&&Number.isFinite(a.stamina)&&a.stamina>=0&&a.stamina<=100&&
   Number.isFinite(a.morale)&&a.morale>=0&&a.morale<=100&&Number.isInteger(a.supplies)&&a.supplies>=0&&a.supplies<=9&&
   Number.isInteger(a.completedHunts)&&a.completedHunts>=0&&Number.isInteger(a.tile?.col)&&Number.isInteger(a.tile?.row)&&
   (a.adventureWins===undefined||Number.isInteger(a.adventureWins)&&a.adventureWins>=0)&&
   (a.adventureLevel===undefined||Number.isInteger(a.adventureLevel)&&a.adventureLevel>=1)&&
   (a.adventureXp===undefined||Number.isInteger(a.adventureXp)&&a.adventureXp>=0)&&
   (a.adventureGold===undefined||Number.isInteger(a.adventureGold)&&a.adventureGold>=0)&&
   (a.adventureLoot===undefined||Array.isArray(a.adventureLoot)&&a.adventureLoot.every(item=>typeof item==="string"))&&
   (a.partyId===undefined||a.partyId===null||typeof a.partyId==="string"));
}
