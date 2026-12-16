import type { Agent } from "./agents";
import type { TilePoint } from "../world/map";
import { isForestWalkable } from "../world/forest";
import { isWalkable } from "../world/map";
import { initializeCompanionResources } from "./companionCombat";

export interface PlayerPartyState {
  memberId: string;
  joinedAt: number;
  lastInviteAt: number;
}
export interface PlayerPartyDecision {
  accepted: boolean;
  state: PlayerPartyState | null;
  agent: Agent;
  reason: string;
}
export interface PlayerPartyPosition { zone: "village" | "forest"; tile: TilePoint; }
const distance=(a:TilePoint,b:TilePoint)=>Math.abs(a.col-b.col)+Math.abs(a.row-b.row);
const cooldown=(minute:number,last:number)=>((minute-last+1440)%1440)<30;

/** The player can invite only a nearby, rested-enough resident who trusts them. */
export function inviteAgentToPlayerParty(agent:Agent,player:PlayerPartyPosition,minute:number,current:PlayerPartyState|null):PlayerPartyDecision {
  const reject=(reason:string):PlayerPartyDecision=>({accepted:false,state:current,agent:{...agent},reason});
  if(current)return reject("你已有隊友，請先讓目前隊友離隊。");
  if(cooldown(minute,agent.lastPlayerInviteMinute??-10000))return reject("這位居民需要一些時間考慮下一次邀請。");
  if(agent.zone!==player.zone||distance(agent.tile,player.tile)>3)return reject("距離太遠，請靠近後再提出邀請。");
  if((agent.relationships?.player??0)<15)return reject("彼此還不夠熟悉，暫時不願同行。");
  if(agent.morale<35)return reject("目前心情不佳，想先整理自己的心情。");
  if(agent.stamina<30)return reject("體力不足，現在無法一起冒險。");
  if(agent.activity==="return")return reject("正準備返回自己的據點，暫時無法同行。");
  const updated:Agent={...initializeCompanionResources(agent),lastPlayerInviteMinute:minute,
    memories:[...(agent.memories??[]),"第"+minute+"分鐘：接受你的組隊邀請，開始共同冒險。"].slice(-12),
    lastDialogue:agent.name+"：「好，我願意和你一起冒險！」"};
  return {accepted:true,state:{memberId:agent.id,joinedAt:minute,lastInviteAt:minute},agent:updated,reason:agent.name+" 接受邀請，加入你的隊伍。"};
}

/** Dismissal preserves the resident's relationship and invitation cooldown. */
export function dismissPlayerParty(state:PlayerPartyState|null,agent:Agent,minute:number):PlayerPartyDecision {
  if(!state||state.memberId!==agent.id)return {accepted:false,state,agent:{...agent},reason:"這位居民目前不是你的隊友。"};
  const updated:Agent={...agent,memories:[...(agent.memories??[]),"第"+minute+"分鐘：結束同行，各自繼續旅程。"].slice(-12),
    lastDialogue:agent.name+"：「這段旅程很愉快，之後有機會再同行。」"};
  return {accepted:true,state:null,agent:updated,reason:agent.name+" 已離開隊伍。"};
}

/** Finds a free walkable tile beside the player; never teleports through obstacles. */
export function findPlayerCompanionFollowTile(player:PlayerPartyPosition,occupied:readonly TilePoint[]=[]):TilePoint|null {
  const blocked=new Set(occupied.map(tile=>tile.col+","+tile.row));
  const walkable=player.zone==="forest"?isForestWalkable:isWalkable;
  const candidates:TilePoint[]=[
    {col:player.tile.col+1,row:player.tile.row+1},{col:player.tile.col-1,row:player.tile.row+1},
    {col:player.tile.col+1,row:player.tile.row-1},{col:player.tile.col-1,row:player.tile.row-1}
  ];
  return candidates.find(tile=>walkable(tile.col,tile.row)&&!blocked.has(tile.col+","+tile.row))??null;
}

export function isValidPlayerParty(value:unknown,world:{agents:readonly Agent[]}):value is PlayerPartyState {
  if(!value||typeof value!=="object")return false;
  const party=value as Partial<PlayerPartyState>;
  return typeof party.memberId==="string"&&world.agents.some(agent=>agent.id===party.memberId)&&
    Number.isInteger(party.joinedAt)&&party.joinedAt!>=0&&party.joinedAt!<1440&&
    Number.isInteger(party.lastInviteAt)&&party.lastInviteAt!>=0&&party.lastInviteAt!<1440;
}
