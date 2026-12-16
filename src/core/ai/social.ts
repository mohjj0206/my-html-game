import type { Agent, AgentActivity } from "./agents";
export interface SocialEncounter { agents:Agent[]; participants:[string,string]; dialogue:string; }
const distance=(a:Agent,b:Agent)=>Math.abs(a.tile.col-b.tile.col)+Math.abs(a.tile.row-b.tile.row);
const topic=(activity:AgentActivity):string=>activity==="hunt"?"最近的狩獵與隊伍分工":activity==="explore"?"探索路線與新發現":activity==="gather"?"採集到的草藥與補給":activity==="rest"?"旅途近況與休息":activity==="return"?"安全返回村莊的路線":"村莊裡最近發生的事";
const voice=(agent:Agent):string=>agent.classId==="warrior"?"我會留意大家的安全。":agent.classId==="mage"?"這件事值得再研究看看。":"我會把這條線索記錄下來。";
export function buildAgentDialogue(first:Agent,second:Agent):string {
 const subject=first.activity==="social"?second.activity:first.activity;
 return first.name+"：「最近想聊聊"+topic(subject)+"。」"+second.name+"：「"+voice(second)+"」";
}
export function resolveSocialInteractions(agents:readonly Agent[],minute:number):SocialEncounter|null {
 const candidates:{a:Agent;b:Agent;distance:number}[]=[];
 for(let i=0;i<agents.length;i++)for(let j=i+1;j<agents.length;j++){
  const a=agents[i],b=agents[j],range=distance(a,b);
  if(a.zone!==b.zone||range>2||(a.activity!=="social"&&b.activity!=="social"))continue;
  const elapsed=(minute-(a.lastSocialMinute??-10000)+1440)%1440;
  const otherElapsed=(minute-(b.lastSocialMinute??-10000)+1440)%1440;
  if(elapsed<60||otherElapsed<60)continue;
  candidates.push({a,b,distance:range});
 }
 candidates.sort((x,y)=>x.distance-y.distance||x.a.id.localeCompare(y.a.id)||x.b.id.localeCompare(y.b.id));
 const selected=candidates[0];
 if(!selected)return null;
 const {a,b}=selected,dialogue=buildAgentDialogue(a,b),bond=a.activity===b.activity?3:2;
 const update=(self:Agent,other:Agent):Agent=>({
  ...self,morale:Math.min(100,self.morale+1),
  relationships:{...(self.relationships??{}),[other.id]:Math.max(-100,Math.min(100,(self.relationships?.[other.id]??0)+bond))},
  memories:[...(self.memories??[]),"第"+minute+"分鐘與"+other.name+"交流："+dialogue].slice(-12),
  lastSocialMinute:minute,lastDialogue:dialogue
 });
 const next=agents.map(agent=>agent.id===a.id?update(a,b):agent.id===b.id?update(b,a):{...agent});
 return {agents:next,participants:[a.id,b.id],dialogue};
}
export function relationshipLabel(score:number):string {
 if(score>=60)return "摯友";if(score>=25)return "好友";if(score>=5)return "熟識";if(score<=-25)return "不合";if(score<0)return "疏遠";return "初識";
}
