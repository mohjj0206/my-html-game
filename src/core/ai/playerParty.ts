import type { Agent } from "./agents";
import type { TilePoint } from "../world/map";
import { isForestWalkable } from "../world/forest";
import { isWalkable } from "../world/map";
import { initializeCompanionResources } from "./companionCombat";

export const PLAYER_PARTY_LIMIT=3;
export interface PlayerPartyState { memberId:string; memberIds:string[]; joinedAt:number; lastInviteAt:number; }
export interface PlayerPartyDecision { accepted:boolean; state:PlayerPartyState|null; agent:Agent; reason:string; }
export interface PlayerPartyPosition { zone:"village"|"forest"; tile:TilePoint; }
const distance=(a:TilePoint,b:TilePoint)=>Math.abs(a.col-b.col)+Math.abs(a.row-b.row);
const cooldown=(minute:number,last:number)=>((minute-last+1440)%1440)<30;
const membersOf=(state:PlayerPartyState|null)=>state?(state.memberIds??[state.memberId]):[];

export function inviteAgentToPlayerParty(agent:Agent,player:PlayerPartyPosition,minute:number,current:PlayerPartyState|null):PlayerPartyDecision {
 const reject=(reason:string):PlayerPartyDecision=>({accepted:false,state:current,agent:{...agent},reason});
 const members=membersOf(current);
 if(members.includes(agent.id))return reject("這位居民已經在你的隊伍中。");
 if(members.length>=PLAYER_PARTY_LIMIT)return reject("隊伍已滿，最多只能帶領三名隊友。");
 if(cooldown(minute,agent.lastPlayerInviteMinute??-10000))return reject("這位居民需要一些時間考慮下一次邀請。");
 if(agent.zone!==player.zone||distance(agent.tile,player.tile)>3)return reject("距離太遠，請靠近後再提出邀請。");
 if((agent.relationships?.player??0)<15)return reject("彼此還不夠熟悉，暫時不願同行。");
 if(agent.morale<35)return reject("目前心情不佳，想先整理自己的心情。");
 if(agent.stamina<30)return reject("體力不足，現在無法一起冒險。");
 if(agent.activity==="return")return reject("正準備返回自己的據點，暫時無法同行。");
 const updated:Agent={...initializeCompanionResources(agent),lastPlayerInviteMinute:minute,
  memories:[...(agent.memories??[]),"第"+minute+"分鐘：接受你的組隊邀請，開始共同冒險。"].slice(-12),
  lastDialogue:agent.name+"：「好，我願意和你一起冒險！」"};
 const next=[...members,agent.id];
 const state:PlayerPartyState={memberId:next[0],memberIds:next,joinedAt:current?.joinedAt??minute,lastInviteAt:minute};
 return {accepted:true,state,agent:updated,reason:agent.name+" 接受邀請，加入你的隊伍（"+next.length+"/"+PLAYER_PARTY_LIMIT+"）。"};
}

export function dismissPlayerParty(state:PlayerPartyState|null,agent:Agent,minute:number):PlayerPartyDecision {
 const members=membersOf(state);
 if(!state||!members.includes(agent.id))return {accepted:false,state,agent:{...agent},reason:"這位居民目前不是你的隊友。"};
 const next=members.filter(id=>id!==agent.id);
 const updated:Agent={...agent,activity:"social",state:"idle",lastActionAt:minute,
  memories:[...(agent.memories??[]),"第"+minute+"分鐘：結束同行，各自繼續旅程。"].slice(-12),
  lastDialogue:agent.name+"：「這段旅程很愉快，之後有機會再同行。」"};
 const nextState=next.length?{...state,memberId:next[0],memberIds:next}:null;
 return {accepted:true,state:nextState,agent:updated,reason:agent.name+" 已離開隊伍。"+(next.length?"目前還有 "+next.length+" 名隊友。":"隊伍已解散。")};
}

export function findPlayerCompanionFollowTile(player:PlayerPartyPosition,occupied:readonly TilePoint[]=[]):TilePoint|null {
 const blocked=new Set(occupied.map(tile=>tile.col+","+tile.row));
 const walkable=player.zone==="forest"?isForestWalkable:isWalkable;
 const candidates:TilePoint[]=[
  {col:player.tile.col+1,row:player.tile.row+1},{col:player.tile.col-1,row:player.tile.row+1},
  {col:player.tile.col+1,row:player.tile.row-1},{col:player.tile.col-1,row:player.tile.row-1},
  {col:player.tile.col+1,row:player.tile.row},{col:player.tile.col-1,row:player.tile.row},
  {col:player.tile.col,row:player.tile.row+1},{col:player.tile.col,row:player.tile.row-1}
 ];
 return candidates.find(tile=>walkable(tile.col,tile.row)&&!blocked.has(tile.col+","+tile.row))??null;
}

export function isValidPlayerParty(value:unknown,world:{agents:readonly Agent[]}):value is PlayerPartyState {
 if(!value||typeof value!=="object")return false;
 const party=value as Partial<PlayerPartyState>;
 const members=Array.isArray(party.memberIds)?party.memberIds:[];
 return members.length>=1&&members.length<=PLAYER_PARTY_LIMIT&&new Set(members).size===members.length&&
  party.memberId===members[0]&&world.agents.filter(agent=>members.includes(agent.id)).length===members.length&&
  Number.isInteger(party.joinedAt)&&party.joinedAt!>=0&&party.joinedAt!<1440&&
  Number.isInteger(party.lastInviteAt)&&party.lastInviteAt!>=0&&party.lastInviteAt!<1440;
}


/** Role-aware formation: warrior faces the threat; mage and ranger hold the rear line. */
export function findPlayerPartyFormationTile(classId:Agent["classId"],player:PlayerPartyPosition,threat:TilePoint,occupied:readonly TilePoint[]=[]):TilePoint|null{
 const dx=Math.sign(threat.col-player.tile.col)||1;
 const dy=Math.sign(threat.row-player.tile.row);
 const forward:TilePoint[]=[
  {col:player.tile.col+dx,row:player.tile.row},
  {col:player.tile.col,row:player.tile.row+(dy||1)},
  {col:player.tile.col,row:player.tile.row-(dy||1)},
  {col:player.tile.col-dx,row:player.tile.row}
 ];
 const rear:TilePoint[]=[
  {col:player.tile.col-dx,row:player.tile.row},
  {col:player.tile.col,row:player.tile.row-(dy||1)},
  {col:player.tile.col,row:player.tile.row+(dy||1)},
  {col:player.tile.col+dx,row:player.tile.row}
 ];
 const blocked=new Set(occupied.map(tile=>tile.col+","+tile.row));
 const walkable=player.zone==="forest"?isForestWalkable:isWalkable;
 const candidates=classId==="warrior"?[...forward,...rear]:[...rear,...forward];
 return candidates.find(tile=>walkable(tile.col,tile.row)&&!blocked.has(tile.col+","+tile.row))??null;
}
