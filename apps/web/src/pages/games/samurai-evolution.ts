import type {Discipline} from './samurai-disciplines.ts';
import {havocAwakenings} from './samurai-havoc-techniques.ts';
export const HAVOC_EVOLVE_COST=30,HAVOC_EVOLVE_DELAY=600,HAVOC_EVOLVE_DURATION=7200;
export type Evolution=typeof havocAwakenings[Discipline]&{powerDamage:number;powerStagger:number;powerHeal:number;spiritPower:number;spiritCadence:number};
const evolved=(school:Discipline,name:string,tip:string,mods:Partial<Evolution>):Evolution=>({...havocAwakenings[school],name,tip,powerDamage:0,powerStagger:0,powerHeal:0,spiritPower:4,spiritCadence:650,...mods});
export const havocEvolutions:Record<Discipline,Evolution>={
 earth:evolved('earth','Mountain Colossus','Stage II: 50% strike armor, heavier hits, longer power stagger.',{armor:.5,speed:.94,damage:2,stagger:90,powerStagger:100}),
 water:evolved('water','Abyssal Leviathan','Stage II: heal 5 HP on clean melee, 2 HP on elemental contact, 22% faster.',{heal:5,powerHeal:2,speed:1.22,armor:.9}),
 air:evolved('air','Storm Emperor','Stage II: 47% faster travel, higher leaps, longer dashes and faster attacks.',{speed:1.47,jump:1.4,dash:21,wind:.92,powerStagger:60}),
 fire:evolved('fire','Solar Dragon','Stage II: +5 melee damage, +2 fire contact damage, faster steps.',{damage:5,speed:1.24,wind:.9,powerDamage:2}),
 light:evolved('light','Seraph Ascendant','Stage II: zero chip on correct guard, 15% strike armor and radiant damage.',{zeroChip:true,armor:.85,speed:1.16,damage:2,powerDamage:1,wind:.9}),
 dark:evolved('dark','Void Sovereign','Stage II: 36% faster windup, longer dashes, +1 shadow contact damage.',{wind:.64,dash:24,speed:1.19,powerDamage:1}),
 necromancer:evolved('necromancer','Reaper Monarch','Stage II: +210 ms melee stagger, +2 melee damage, longer grave stagger and two puppets if none active.',{stagger:210,damage:2,powerStagger:110}),
 summoner:evolved('summoner','Astral Dominion','Stage II: stronger spirit follow-ups, faster recharge and more speed.',{spirit:true,spiritPower:6,spiritCadence:420,speed:1.22,powerDamage:1})
};
export function canEvolve(mask:number,now:number,started:number,until:number,stage:number){
 return mask===1023&&stage===1&&now>=started+HAVOC_EVOLVE_DELAY&&now<until;
}
