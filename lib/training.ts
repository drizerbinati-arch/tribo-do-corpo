import {shift,type Entry,type Student,type Assessment,type Feedback,type Session,type Plan,type Round} from "./gym";
export type Item=Session["items"][number];
export type Exercise=Plan["exercises"][number];
export type SeriesChange=
 | {op:"set";index:number;entry:Round}
 | {op:"finish";feedback?:Feedback}
 | {op:"feedback";feedback:Feedback}
 | {op:"reopen"};
export type SaveSeries=(p:Plan,exercise:Exercise,change:SeriesChange,usageId?:string)=>Promise<boolean>;
export const kgText=(x:number)=>x.toLocaleString("pt-BR",{maximumFractionDigits:2})+" kg";
export const exerciseKey=(e:Exercise)=>JSON.stringify([e.machineId,e.name.toLocaleLowerCase("pt-BR").trim(),e.movementId==="off"?"":e.movementId||""]);
export function describe(item:Item){
  return item.rounds?.map(r=>r.reps+" × "+kgText(r.kg)).join(" · ")??item.sets+" × "+item.reps+" · "+kgText(item.kg);
}
// Não converter tempo, faixas de repetições ou texto livre em volume.
function repsCount(s:string){
  return /^\d{1,5}$/.test(s.trim())&&Number(s)>0?Number(s):null;
}
export function volume(item:Item):number|null{
  if(item.rounds){
    let sum=0;
    for(const r of item.rounds){
      const reps=repsCount(r.reps);
      if(reps===null||r.kg<=0)return null;
      sum+=r.kg*reps;
    }
    return sum;
  }
  if(item.kg<=0)return null;
  const counts=item.reps.split(/[,;/]/).map(repsCount);
  if(counts.includes(null))return null;
  if(counts.length===1)return item.kg*item.sets*counts[0]!;
  return counts.length===item.sets?item.kg*counts.reduce<number>((a,b)=>a+b!,0):null;
}
export function seriesHistory(sessions:Session[],day:string){
 const map=new Map<string,{date:string;item:Item;name:string;volume:number|null;peak:number;record:boolean}[]>();
 const best=new Map<string,number>();
 for(const s of sessions.filter(s=>s.date<=day).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))){
   for(const item of s.items){
     if(!item.done)continue;
     const k=exerciseKey(item),list=map.get(k)??[],prior=best.get(k)??0;
     const peak=item.rounds?Math.max(...item.rounds.map(r=>r.kg)):item.kg;
     list.push({date:s.date,item,name:s.name,volume:volume(item),peak,record:prior>0&&peak>prior});
     best.set(k,Math.max(prior,peak));
     map.set(k,list);
   }
 }
 return map;
}
export function previousItem(sessions:Session[],e:Exercise,day:string){
 const key=exerciseKey(e);
 for(const s of sessions.filter(s=>s.date<day).sort((a,b)=>b.date.localeCompare(a.date))){
    const item=s.items.find(i=>i.done&&exerciseKey(i)===key);
    if(item)return {date:s.date,item};
 }
}
export function periodStart(day:string,p:string){
 if(["7","30","90"].includes(p))return shift(day,1-Number(p));
 if(p!=="6m"&&p!=="12m")return "0000-01-01";
 const d=new Date(day+"T12:00:00Z"),n=d.getUTCDate();
 d.setUTCDate(1);
 d.setUTCMonth(d.getUTCMonth()-(p==="6m"?6:12));
 const end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1,0);
 d.setUTCDate(Math.min(n,end.getUTCDate()));
 return shift(d.toISOString().slice(0,10),1);
}
export const groups=[
 ["pain","Desconforto"],["feedback","Outros relatos"],["review","Revisar fichas"],
 ["away","Sem registros"],["flat","Carga estável"],["record","Recordes"],["assessment","Reavaliações"],["seen","Lidos"]
] as const;
export type Group=(typeof groups)[number][0];
export type Signal={studentId:string;student:string;group:Group;date:string;title:string;detail:string;planId?:string;session?:Session;item?:Item};
export function trainingSignals(data:Entry[],day:string){
 const students=data.filter((e):e is Student=>e.kind==="student"&&!e.demo);
 const buckets=new Map<string,Entry[]>();
 for(const e of data)if("studentId" in e){
   const list=buckets.get(e.studentId)??[];list.push(e);buckets.set(e.studentId,list);
 }
 const events:Signal[]=[];
 for(const st of students){
   const rows=buckets.get(st.id)??[];
   const sessions=rows.filter((s):s is Session=>s.kind==="session"&&s.date<=day).sort((a,b)=>b.date.localeCompare(a.date));
   const add=(row:Omit<Signal,"student"|"studentId">)=>events.push({...row,student:st.name,studentId:st.id});
   for(const s of sessions)for(const item of s.items){
     if(!item.feedback)continue;
     const f=item.feedback;
     add({group:f.readAt?"seen":f.level==="Dor ou desconforto"?"pain":"feedback",date:s.date,
       title:item.name+" · "+f.level,detail:f.note||s.name,session:s,item,planId:s.planId});
   }
   for(const row of rows)if(row.kind==="plan"&&row.reviewDate&&row.reviewDate<=shift(day,7)){
     add({group:"review",title:row.name,date:row.reviewDate,detail:row.reviewDate<day?"Revisão atrasada":"Revisão em até 7 dias",planId:row.id});
   }
   const last=sessions.find(s=>s.items.some(i=>i.done||i.rounds?.length));
   if(last&&last.date<=shift(day,-7))add({group:"away",title:"Última execução registrada",date:last.date,detail:"Sem séries registradas há pelo menos 7 dias."});
   const latest=rows.filter((e):e is Assessment=>e.kind==="assessment"&&e.date<=day).sort((a,b)=>b.date.localeCompare(a.date))[0];
   if(latest?.nextDate&&latest.nextDate<=shift(day,14))add({group:"assessment",date:latest.nextDate,title:"Reavaliação física",detail:latest.nextDate<day?"Data ultrapassada":"Prevista em até 14 dias"});
   for(const h of seriesHistory(sessions,day).values()){
     const last=h.at(-1)!;
     const record=h.findLast(p=>p.record&&p.date>=shift(day,-6));
     if(record)add({group:"record",date:record.date,title:record.item.name,detail:"Novo máximo · "+kgText(record.peak)});
     const baseline=h.findLast(p=>p.date<=shift(day,-30)&&p.date>=shift(day,-90));
     const recent=h.filter(p=>p.date>shift(day,-30));
     if(baseline&&baseline.peak>0&&last.date>=shift(day,-6)&&new Set(recent.map(p=>p.date)).size>=2&&recent.every(p=>p.peak<=baseline.peak)){
       add({group:"flat",date:last.date,title:last.item.name,detail:"Sem novo máximo em 30 dias. Confira a meta da ficha e as repetições."});
     }
   }
 }
 return events.sort((a,b)=>b.date.localeCompare(a.date)||a.student.localeCompare(b.student,"pt-BR"));
}
