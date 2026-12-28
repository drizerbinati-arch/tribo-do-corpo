import type { Entry, Student, Session, Checkin, Assessment } from "./gym";
import { shift, today } from "./gym";
export type Offer={kind:"offer";id:string;name:string;price:number;vip:boolean;active:boolean;benefits:string;period:"Mensal"|"Trimestral"|"Anual";evolution?:boolean;equipment?:boolean;ranking?:boolean};
export type Subscription={kind:"subscription";id:string;studentId:string;offerId:string;due:string;status:"Ativo"|"Pendente"|"Pausado";price:number};
export type Payment={kind:"payment";id:string;studentId:string;amount:number;date:string;method:string;reference:string};
export type Settings={kind:"settings";id:"settings";name:string;prizes:string[];attendance:number;workout:number;equipment:number;assessment:number;weekly:number;challenge:number;dailyCap:number;machineCap:number;minSeconds:number;autoClose?:boolean};
export type Challenge={kind:"challenge";id:string;name:string;description:string;start:string;end:string;target:number;metric:"Presenças"|"Treinos";active:boolean};
export type Winner={studentId:string;name:string;points:number;position:number;prize:string};
export type Award={kind:"award";id:string;month:string;winners:Winner[];closedAt:string;delivered:string[]};
export type ClubRecord=Offer|Subscription|Payment|Settings|Challenge|Award;
export type Usage={usageOnly?:boolean;planId?:string;exerciseId?:string;id:string;machineId:string;studentId:string;started:number;ended:number|null;day:string;exercise:string;sets:number;reps:string;kg:number;source:"Etiqueta"|"Manual";cancelled?:boolean};
export type Member={email:string;studentId:string;enabled:number};
export const defaultSettings:Settings={kind:"settings",id:"settings",name:"Tribo do Corpo Academia",prizes:["Mensalidade grátis","50% de desconto","Kit de brindes"],attendance:20,workout:30,equipment:5,assessment:30,weekly:100,challenge:200,dailyCap:100,machineCap:6,minSeconds:30,autoClose:true};
export const brl=(num:number)=>num.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const monthNow=()=>today().slice(0,7);
export function rank(entries:Entry[],use:Usage[],records:ClubRecord[],month:string,unit="",includeDemo=false){
 const cfg=(records.find(r=>r.kind==="settings") as Settings)||defaultSettings;
 const students=entries.filter((e):e is Student=>e.kind==="student"&&(includeDemo||!e.demo)&&(!unit||e.unit===unit));
 return students.map(s=>{
  const check=entries.filter((e):e is Checkin=>e.kind==="checkin"&&e.studentId===s.id&&e.date.startsWith(month));
  const sessions=entries.filter((e):e is Session=>e.kind==="session"&&e.studentId===s.id&&e.date.startsWith(month)&&e.items.every(i=>i.done));
  const assessments=entries.filter((e):e is Assessment=>e.kind==="assessment"&&e.studentId===s.id&&e.date.startsWith(month));
  const uses=use.filter(u=>u.studentId===s.id&&u.day.startsWith(month)&&u.ended&&!u.cancelled&&u.ended-u.started>=cfg.minSeconds*1000);
  const days=[...new Set([...check.map(x=>x.date),...sessions.map(x=>x.date),...assessments.map(x=>x.date),...uses.map(x=>x.day)])];
  let attendance=0,workout=0,equipment=0,assessment=0,base=0;
  for(const d of days){const a=check.some(x=>x.date===d)?cfg.attendance:0;const w=sessions.some(x=>x.date===d)?cfg.workout:0;const e=Math.min(cfg.machineCap,new Set(uses.filter(u=>u.day===d).map(u=>u.machineId)).size)*cfg.equipment;const f=assessments.some(x=>x.date===d)?cfg.assessment:0;attendance+=a;workout+=w;equipment+=e;assessment+=f;base+=Math.min(cfg.dailyCap,a+w+e+f);}
  const weeks=new Map<string,Set<string>>();for(const x of check){const d=new Date(x.date+"T12:00:00Z");const k=shift(x.date,-((d.getUTCDay()+6)%7));if(!weeks.has(k))weeks.set(k,new Set());weeks.get(k)!.add(x.date);}
  const weekly=[...weeks.values()].filter(v=>v.size>=3).length*cfg.weekly;
  const completed=records.filter((r):r is Challenge=>r.kind==="challenge"&&r.active&&r.end.startsWith(month)&&r.end<=today()).filter(c=>new Set((c.metric==="Presenças"?entries.filter((e):e is Checkin=>e.kind==="checkin"&&e.studentId===s.id):entries.filter((e):e is Session=>e.kind==="session"&&e.studentId===s.id&&e.items.every(i=>i.done))).filter(x=>x.date>=c.start&&x.date<=c.end).map(x=>x.date)).size>=c.target);
  const challenge=completed.length*cfg.challenge;
  return {studentId:s.id,name:s.name,unit:s.unit||"Sem unidade",points:base+weekly+challenge,attendance,workout,equipment,assessment,weekly,challenge,days:check.length,completed:completed.length};
 }).sort((a,b)=>b.points-a.points||b.days-a.days||a.name.localeCompare(b.name,"pt-BR")||a.studentId.localeCompare(b.studentId)).map((r,i)=>({...r,position:i+1}));
}
