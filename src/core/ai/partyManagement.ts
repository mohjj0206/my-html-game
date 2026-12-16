import type { Agent } from "./agents";
import type { PlayerPartyState } from "./playerParty";
import { companionMaxHp, companionMaxMp, type CompanionCombatTactic } from "./companionCombat";
export interface PartyMemberStatus { agent:Agent; hp:number; maxHp:number; hpRatio:number; mp:number; maxMp:number; stamina:number; downed:boolean; tactic:CompanionCombatTactic; }
export function getPartyMemberStatuses(agents:readonly Agent[],party:PlayerPartyState|null):PartyMemberStatus[]{
 if(!party)return [];
 return party.memberIds.flatMap(id=>{const agent=agents.find(candidate=>candidate.id===id);if(!agent)return [];
  const maxHp=companionMaxHp(agent),hp=Math.max(0,Math.min(maxHp,agent.companionHp??maxHp));
  const maxMp=companionMaxMp(agent),mp=Math.max(0,Math.min(maxMp,agent.companionMp??maxMp));
  return [{agent,hp,maxHp,hpRatio:maxHp>0?hp/maxHp:0,mp,maxMp,stamina:Math.max(0,Math.min(100,agent.stamina)),downed:hp<=0,tactic:agent.combatTactic??"balanced"}];});
}
export function selectMostInjuredPartyMember(agents:readonly Agent[],party:PlayerPartyState|null):Agent|undefined{
 return getPartyMemberStatuses(agents,party).sort((a,b)=>Number(b.downed)-Number(a.downed)||a.hpRatio-b.hpRatio)[0]?.agent;
}
export function setPartyCombatTactic(agents:readonly Agent[],party:PlayerPartyState|null,tactic:CompanionCombatTactic):Agent[]{
 if(!party)return agents.map(agent=>({...agent}));
 const ids=new Set(party.memberIds);
 return agents.map(agent=>ids.has(agent.id)?{...agent,combatTactic:tactic}:{...agent});
}
const ORDER:CompanionCombatTactic[]=["balanced","aggressive","defensive"];
export function nextPartyCombatTactic(current:CompanionCombatTactic|undefined):CompanionCombatTactic{
 const index=ORDER.indexOf(current??"balanced");return ORDER[(index+1)%ORDER.length];
}
