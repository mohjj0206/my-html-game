import { createCharacter, type Character } from "../character/character";
import { playerAttack, monsterAttack, skillForClass } from "../combat/combat";
import { createMonster, type MonsterId } from "../combat/monsters";
import type { Agent } from "./agents";
import { companionEquipmentBonuses } from "./companionEquipment";
import { companionMaxHp, companionMaxMp } from "./companionCombat";

export interface PartyCombatMember { agent:Agent; character:Character; threat:number; }
export interface PartyCombatResult {
  won:boolean;
  rounds:number;
  monsterName:string;
  xp:number;
  members:PartyCombatMember[];
  events:string[];
  supportActions:number;
  finalThreat:Record<string,number>;
}

function characterFor(agent:Agent):Character {
 const base=createCharacter(agent.classId,agent.name), level=agent.adventureLevel??1;
 const gear=companionEquipmentBonuses(agent);
 const tactic=agent.combatTactic??"balanced";
 const attackScale=tactic==="aggressive"?1.12:tactic==="defensive"?0.92:1;
 const defenseScale=tactic==="defensive"?1.18:tactic==="aggressive"?0.9:1;
 const hpRatio=agent.companionHp===undefined?0.25+agent.stamina/135:agent.companionHp/companionMaxHp(agent);
 const mpRatio=agent.companionMp===undefined?0.7:agent.companionMp/companionMaxMp(agent);
 return {...base,level,xp:(agent.adventureXp??0)%(level*100),xpToNext:level*100,
  hp:Math.max(0,Math.min(base.maxHp,Math.floor(base.maxHp*hpRatio))),mp:Math.max(0,Math.min(base.maxMp,Math.floor(base.maxMp*mpRatio))),
  attack:Math.max(1,Math.floor((base.attack+(level-1)*2+gear.attack)*attackScale)),
  defense:Math.max(0,Math.floor((base.defense+Math.floor((level-1)/2)+gear.defense)*defenseScale)),
  magic:Math.max(1,Math.floor((base.magic+(level-1)*2+gear.attack*0.35)*attackScale))};
}

/** Monsters choose targets using their own temperament and the party's accumulated threat. */
export function choosePartyMonsterTarget(members:readonly PartyCombatMember[],monsterId:MonsterId):PartyCombatMember|null {
 const alive=members.filter(member=>member.character.hp>0);
 if(!alive.length)return null;
 if(monsterId==="wolf")return alive.slice().sort((a,b)=>b.threat-a.threat||a.character.hp-b.character.hp||a.agent.id.localeCompare(b.agent.id))[0];
 return alive.slice().sort((a,b)=>a.character.hp/a.character.maxHp-b.character.hp/b.character.maxHp||b.threat-a.threat||a.agent.id.localeCompare(b.agent.id))[0];
}

/** Mages spend mana to rescue a critically wounded ally before the monster's next turn. */
export function supportHeal(mage:PartyCombatMember,ally:PartyCombatMember):number {
 if(mage.agent.classId!=="mage"||mage.character.hp<=0||mage.character.mp<18)return 0;
 if(ally.character.hp<=0||ally.character.hp/ally.character.maxHp>0.45)return 0;
 const amount=Math.min(ally.character.maxHp-ally.character.hp,Math.max(1,Math.floor(ally.character.maxHp*0.28)));
 if(amount<=0)return 0;
 mage.character={...mage.character,mp:mage.character.mp-18};
 ally.character={...ally.character,hp:ally.character.hp+amount};
 mage.threat+=3;
 return amount;
}

export function simulatePartyCombat(agents:readonly [Agent,Agent],monsterId:MonsterId):PartyCombatResult {
 const members:PartyCombatMember[]=agents.map(agent=>({agent,character:characterFor(agent),threat:0}));
 const monster=createMonster(monsterId),events:string[]=[];
 const order=members.slice().sort((a,b)=>{const rank=(id:Agent["classId"])=>id==="warrior"?0:id==="ranger"?1:2;return rank(a.agent.classId)-rank(b.agent.classId)||a.agent.id.localeCompare(b.agent.id);});
 let rounds=0,supportActions=0;
 while(monster.hp>0&&members.some(member=>member.character.hp>0)&&rounds<12){
  rounds++;
  const mage=members.find(member=>member.agent.classId==="mage"&&member.character.hp>0);
  const wounded=members.filter(member=>member.agent.id!==mage?.agent.id&&member.character.hp>0).sort((a,b)=>a.character.hp/a.character.maxHp-b.character.hp/b.character.maxHp||a.agent.id.localeCompare(b.agent.id))[0];
  if(mage&&wounded){
   const healed=supportHeal(mage,wounded);
   if(healed>0){supportActions++;events.push(mage.agent.name+"施展治療，恢復 "+healed+" HP 給"+wounded.agent.name+"。");}
  }
  for(const member of order){
   if(member.character.hp<=0||monster.hp<=0)continue;
   const skill=rounds%2===1?skillForClass(member.agent.classId):undefined;
   const hit=playerAttack(member.character,monster,skill);
   member.character=hit.character;
   Object.assign(monster,hit.monster);
   const roleThreat=member.agent.classId==="warrior"?10:member.agent.classId==="ranger"?2:0;
   member.threat+=hit.damage+roleThreat;
   events.push(member.agent.name+(skill?"施放職業技能":"普通攻擊")+"，造成 "+hit.damage+" 傷害。");
  }
  if(monster.hp<=0)break;
  const target=choosePartyMonsterTarget(members,monsterId);
  if(target){
   const hit=monsterAttack(target.character,monster);
   target.character=hit.character;
   target.threat+=hit.damage;
   events.push(monster.name+"反擊"+target.agent.name+"，造成 "+hit.damage+" 傷害。");
  }
 }
 const won=monster.hp<=0;
 events.push(won?"隊伍擊敗"+monster.name+"。":"隊伍體力耗盡，撤退整補。");
 return {won,rounds,monsterName:monster.name,xp:won?monster.xpReward:0,members,events,supportActions,finalThreat:Object.fromEntries(members.map(member=>[member.agent.id,member.threat]))};
}
