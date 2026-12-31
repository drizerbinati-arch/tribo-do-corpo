import {shift,weekdays,type Session,type Plan} from "./gym";
import type {Floor,Station} from "./floor-plan";
import {verifiedWorkoutDays} from "./rewards";
import {exerciseKey} from "./training";
export type Service={id:string;machine:string;kind:"preventive"|"defect";note:string;due:string;blocked:boolean;closed:string|null;resolution:string|null;supplier:string|null;cents:number|null;photo:boolean};
export type Device=Station&{interval:number;hours:number;nextCheck?:string};
export type Heat={id:string;starts:number;ms:number;complete:number;duration:number;hour:number[]};
export type TimeLog={machine_id:string;started:string|number;ended:string|number|null;cancelled?:boolean};
export type TVTheme="dark"|"light"|"auto";
export type Sign={theme?:TVTheme;enabled:boolean;notice:string;promo:string;map:boolean;version:number};
export type Studio={day:string;days:number;from:string;plan:Floor|null;busy:string[];stations:Device[];heat:Heat[];work:Service[];sign:Sign;canPair:boolean};
export type Broadcast={theme?:TVTheme;day:string;stamp:number;plan:Floor|null;busy:string[];stations:(Station&{waiting?:number})[];notice:string;promo:string;leaders:{alias:string;points:number}[];classes:{name:string;day:string;start:number}[];challenges:{title:string;metric:string;target:number;end:string}[];portal:string};
export const emptyHeat=(id:string):Heat=>({id,starts:0,ms:0,complete:0,duration:0,hour:Array(24).fill(0)});
// Split clipped usage at hourly boundaries. Operational dates follow São Paulo (UTC-3).
export function heatReport(ids:string[],uses:TimeLog[],start:number,now:number){
 const by=new Map(ids.map(id=>[id,emptyHeat(id)]));
 const hour=3600000;
 for(const u of uses){
  const m=by.get(u.machine_id),s=Number(u.started),end=u.ended==null?now:Math.min(now,Number(u.ended));
  if(!m||u.cancelled||end<=start||s>now||s>=end)continue;
  if(s>=start){m.starts++;if(u.ended!=null){m.complete++;m.duration+=end-s}}
  let t=Math.max(s,start);
  while(t<end){
   const stop=Math.min(end,(Math.floor(t/hour)+1)*hour),index=(new Date(t).getUTCHours()+21)%24;
   m.ms+=stop-t;m.hour[index]+=stop-t;t=stop;
  }
 }
 return [...by.values()].sort((a,b)=>b.ms-a.ms||b.starts-a.starts);
}
export function elapsed(ms:number){
 if(ms<1)return "0 min";
 const min=Math.round(ms/60000);if(!min)return "< 1 min";
 return min<60?min+" min":Math.floor(min/60)+" h"+(min%60?" "+min%60+" min":"");
}
export const dateText=(s:string)=>s.slice(0,10).split("-").reverse().join("/");
export const timeText=(v:number)=>[Math.floor(v/60),v%60].map(n=>String(n).padStart(2,"0")).join(":");
export const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function metrics(sessions:Session[],attendance:string[],day:string){
 const valid=sessions.filter(s=>s.date<=day),days=verifiedWorkoutDays(valid,new Set(attendance),day),week=shift(day,-((weekdays(day)+6)%7));
 const current=day.slice(0,7),prev=shift(current+"-01",-1).slice(0,7);
 const streakSet=new Set(days);let streak=0;
 for(let d=days.at(-1)===day?day:shift(day,-1);streakSet.has(d);d=shift(d,-1))streak++;
 const records=new Map<string,{name:string;kg:number;day:string;previous:number}>();
 for(const s of [...valid].sort((a,b)=>a.date.localeCompare(b.date)))for(const item of s.items){
  if(!item.done||item.kg<=0)continue;
  const key=exerciseKey(item),old=records.get(key);
  if(!old||item.kg>old.kg)records.set(key,{name:item.name,kg:item.kg,day:s.date,previous:old?.kg??0});
 }
 const count=(m:string)=>days.filter(d=>d.startsWith(m)).length;
 return {day,week,days:days.length,series:streak,verified:days.includes(day),attended:attendance.includes(day),current:count(current),prev:count(prev),
  weekly:days.filter(d=>d>=week).length,dates:days.filter(d=>d>=week),records:[...records.values()].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,12)};
}
export type Missions=ReturnType<typeof metrics>&{consent:boolean;alias:string;active:boolean;balance:number;attendancePoints:number;workoutPoints:number;earnedToday:number;eligible:boolean};
export function smartNext(plan:Plan|undefined,session:Session|undefined,machines:Station[],busy:string[],active?:string){
 const pending=plan?.exercises.filter(e=>!session?.items.some(x=>x.id===e.id&&x.done))??[];
 const first=pending.find(e=>active&&e.machineId===active)??pending[0];
 const free=(id:string)=>!id||id===active||(!busy.includes(id)&&machines.some(m=>m.id===id&&m.status==="Disponível"));
 const waiting=!!first&&!free(first.machineId);
 const alternate=waiting&&!active?pending.find(e=>e.id===first.alternativeId&&e.id!==first.id&&free(e.machineId)):undefined;
 return {first,waiting,alternate,next:alternate??first};
}
