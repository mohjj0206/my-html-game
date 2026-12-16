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

export type PlayerInteractionChoice = "ask" | "help" | "praise" | "insult";
export interface PlayerInteractionResult { agent:Agent; response:string; relationship:number; accepted:boolean; }
const playerResponses:Record<PlayerInteractionChoice,(agent:Agent)=>string>={
 ask:agent=>agent.classId==="mage"?"我最近正在研究森林裡的古老符文，也許下次能告訴你更多。":"最近森林的動靜不少，我會把值得注意的事告訴你。",
 help:agent=>agent.classId==="warrior"?"有你的支援，我守護村莊時更安心了。":"謝謝你願意幫忙，我會記得這份情誼。",
 praise:agent=>agent.classId==="ranger"?"謝謝你的肯定，我會繼續做好巡察。":"聽到你的肯定，今天的辛苦都值得了。",
 insult:()=>"如果你不願意尊重我，那我們暫時沒有什麼好談的。"
};
/** Applies one meaningful player choice to an AI resident; the world state remains authoritative. */
export function interactWithAgent(agent:Agent,choice:PlayerInteractionChoice,minute:number):PlayerInteractionResult {
 const elapsed=(minute-(agent.lastPlayerInteractionMinute??-10000)+1440)%1440;
 if(elapsed<10)return {agent,response:agent.name+"：「我們剛談過，讓我先忙完手邊的事吧。」",relationship:agent.relationships?.player??0,accepted:false};
 const delta:Record<PlayerInteractionChoice,number>={ask:1,help:5,praise:3,insult:-8};
 const relationship=Math.max(-100,Math.min(100,(agent.relationships?.player??0)+delta[choice]));
 const morale=Math.max(0,Math.min(100,agent.morale+(choice==="insult"?-5:choice==="help"?3:1)));
 const response=agent.name+"：「"+playerResponses[choice](agent)+"」";
 const memory="第"+minute+"分鐘，你選擇"+({ask:"詢問近況",help:"提供協助",praise:"給予稱讚",insult:"出言不遜"} as const)[choice]+"；關係"+(delta[choice]>=0?"+":"")+delta[choice]+"。";
 const updated:Agent={...agent,morale,relationships:{...(agent.relationships??{}),player:relationship},memories:[...(agent.memories??[]),memory].slice(-12),lastPlayerInteractionMinute:minute,lastDialogue:response};
 return {agent:updated,response,relationship,accepted:true};
}

export interface AiSupportEvent { agents:Agent[]; helperId:string; requesterId:string; message:string; }
/** A trusted nearby companion may spend one supply to help a tired adventurer. */
export function resolveAiSupportRequests(agents:readonly Agent[],minute:number):Agent[]|null {
 const requesters=agents.filter(agent=>agent.zone==="forest"&&agent.stamina<=25)
  .slice().sort((a,b)=>a.id.localeCompare(b.id));
 for(const requester of requesters){
  const requesterElapsed=(minute-(requester.lastSupportMinute??-10000)+1440)%1440;
  if(requesterElapsed<60)continue;
  const helpers=agents.filter(agent=>agent.id!==requester.id&&agent.zone===requester.zone&&
   Math.abs(agent.tile.col-requester.tile.col)+Math.abs(agent.tile.row-requester.tile.row)<=2&&
   agent.stamina>=35&&agent.supplies>0&&
   (agent.relationships?.[requester.id]??0)>=15&&(requester.relationships?.[agent.id]??0)>=15&&
   (minute-(agent.lastSupportMinute??-10000)+1440)%1440>=60)
   .slice().sort((a,b)=>(b.relationships?.[requester.id]??0)-(a.relationships?.[requester.id]??0)||a.id.localeCompare(b.id));
  const helper=helpers[0];
  if(!helper)continue;
  const message=helper.name+" 支援了疲憊的 "+requester.name+"，分享補給並鼓舞士氣。";
  return agents.map(agent=>{
   if(agent.id===helper.id)return {...agent,supplies:Math.max(0,agent.supplies-1),stamina:Math.max(0,agent.stamina-2),morale:Math.min(100,agent.morale+2),lastSupportMinute:minute,memories:[...(agent.memories??[]),message].slice(-12)};
   if(agent.id===requester.id)return {...agent,stamina:Math.min(100,agent.stamina+12),morale:Math.min(100,agent.morale+4),lastSupportMinute:minute,relationships:{...(agent.relationships??{}),[helper.id]:Math.min(100,(agent.relationships?.[helper.id]??0)+2)},memories:[...(agent.memories??[]),message].slice(-12)};
   return {...agent};
  });
 }
 return null;
}
/** Uses the latest remembered player interaction to make greetings context-aware. */
export function buildPlayerGreeting(agent:Agent):string {
 const memory=[...(agent.memories??[])].reverse().find(item=>item.includes("你選擇"));
 if(!memory)return agent.name+"：「"+agent.persona+"。很高興見到你，冒險者。」";
 if(memory.includes("提供協助"))return agent.name+"：「上次你願意伸出援手，我一直記在心裡。今天有什麼需要嗎？」";
 if(memory.includes("給予稱讚"))return agent.name+"：「謝謝你上次的鼓勵，我仍記得那份肯定。」";
 if(memory.includes("出言不遜"))return agent.name+"：「上次的不愉快我還記得，希望今天我們能好好談談。」";
 return agent.name+"：「又見面了。上次聊到的事，我還記得。」";
}
