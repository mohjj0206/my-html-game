import {describe,expect,it} from "vitest";
import {createAiWorld} from "../../src/core/ai/agents";
import {inviteAgentToPlayerParty,type PlayerPartyState} from "../../src/core/ai/playerParty";
import {getPartyMemberStatuses,nextPartyCombatTactic,selectMostInjuredPartyMember,setPartyCombatTactic} from "../../src/core/ai/partyManagement";
describe("party management commands and status",()=>{
 const world=createAiWorld(0),player={zone:"village" as const,tile:{col:10,row:9}};
 const trusted=(i:number)=>({...world.agents[i],zone:"village" as const,tile:{col:10+i,row:8},stamina:80,morale:70,relationships:{player:25}});
 const makeParty=()=>{let party:PlayerPartyState|null=null;for(let i=0;i<3;i++)party=inviteAgentToPlayerParty(trusted(i),player,500+i,party).state;return party;};
 it("returns party members in party order with normalized resources",()=>{const party=makeParty()!;const agents=world.agents.map(a=>party.memberIds.includes(a.id)?{...a,companionHp:a.id===party.memberIds[0]?0:30,companionMp:12}:a);const s=getPartyMemberStatuses(agents,party);expect(s.map(x=>x.agent.id)).toEqual(party.memberIds);expect(s[0].downed).toBe(true);expect(s[0].hpRatio).toBe(0);expect(s[1].mp).toBe(12);expect(s[1].stamina).toBe(80);});
 it("selects a downed companion before living injured members",()=>{const p=makeParty()!;const a=world.agents.map(x=>p.memberIds.includes(x.id)?{...x,companionHp:x.id===p.memberIds[1]?1:x.id===p.memberIds[2]?0:70}:x);expect(selectMostInjuredPartyMember(a,p)?.id).toBe(p.memberIds[2]);});
 it("selects the lowest HP ratio when nobody is downed",()=>{const p=makeParty()!;const a=world.agents.map(x=>p.memberIds.includes(x.id)?{...x,companionHp:x.id===p.memberIds[0]?60:x.id===p.memberIds[1]?10:40}:x);expect(selectMostInjuredPartyMember(a,p)?.id).toBe(p.memberIds[1]);});
 it("applies a stance to every party member but not other residents",()=>{const p=makeParty()!;const a=setPartyCombatTactic(world.agents,p,"defensive");expect(a.filter(x=>p.memberIds.includes(x.id)).every(x=>x.combatTactic==="defensive")).toBe(true);expect(a.find(x=>x.id===world.agents[4].id)?.combatTactic).toBeUndefined();});
 it("cycles the party stance in a stable order",()=>{expect(nextPartyCombatTactic(undefined)).toBe("aggressive");expect(nextPartyCombatTactic("aggressive")).toBe("defensive");expect(nextPartyCombatTactic("defensive")).toBe("balanced");});
 it("does not mutate the source agents",()=>{const p=makeParty()!;const before=world.agents.map(x=>x.combatTactic);const a=setPartyCombatTactic(world.agents,p,"aggressive");expect(world.agents.map(x=>x.combatTactic)).toEqual(before);expect(a).not.toBe(world.agents);});
 it("safely handles a missing party",()=>{expect(setPartyCombatTactic(world.agents,null,"defensive").every((x,i)=>x.combatTactic===world.agents[i].combatTactic)).toBe(true);});
});
