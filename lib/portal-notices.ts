import {prettyDate,shift,weekdays,type Entry,type Plan,type Assessment,type Session} from "./gym";
import {badgeLabels,levelLabels,type EvolutionEvent,type EvolutionSummary} from "./evolution";
import type {Subscription} from "./club";
import {clockLabel,kindLabels,type AppointmentKind} from "./appointments";
export type NoticeTab="Treino"|"Agenda"|"Meu plano"|"Evolução"|"Níveis"|"Rewards";
export type Notice={id:string;type:"training"|"assessment"|"renewal"|"appointment"|"feedback"|"evolution"|"rewards";title:string;detail:string;date:string;tab:NoticeTab;read:boolean};
export type NoticeAppointment={id:string;day:string;start:number;end:number;kind:AppointmentKind;status:string;version:number};
export function buildNotices(data:Entry[],sub:Subscription|undefined,appointments:NoticeAppointment[],day:string,minute:number,read:Set<string>=new Set(),extra:Omit<Notice,"read">[]=[]):Notice[]{
 const notices:Notice[]=[];
 const add=(n:Omit<Notice,"read">)=>notices.push({...n,read:read.has(n.id)});
 const sessions=data.filter((e):e is Session=>e.kind==="session");
 for(const plan of data.filter((e):e is Plan=>e.kind==="plan")){
   if(plan.days.includes(weekdays(day))&&plan.exercises.some(e=>!sessions.some(s=>s.date===day&&s.planId===plan.id&&s.items.some(i=>i.id===e.id&&i.done))))
     add({id:"training:"+plan.id+":"+day,type:"training",title:"Seu treino de hoje",detail:plan.name+" · "+plan.exercises.length+" exercícios",date:day,tab:"Treino"});
 }
 const latest=data.filter((e):e is Assessment=>e.kind==="assessment"&&e.date<=day).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const open=appointments.filter(a=>["scheduled","confirmed"].includes(a.status)&&(a.day>day||a.day===day&&a.end>minute));
 if(latest?.nextDate&&latest.nextDate<=shift(day,14)&&!open.some(a=>["assessment","reassessment"].includes(a.kind)))
   add({id:"assessment:"+latest.id+":"+latest.nextDate,type:"assessment",title:latest.nextDate<day?"Reavaliação pendente":"Hora de planejar sua reavaliação",detail:"Previsão: "+prettyDate(latest.nextDate)+". Consulte a agenda com a equipe.",date:latest.nextDate,tab:"Agenda"});
 if(sub&&sub.status!=="Pausado"&&sub.due<=shift(day,7))
   add({id:"renewal:"+sub.id+":"+sub.due,type:"renewal",title:sub.due<day?"Renovação pendente":sub.due===day?"Seu plano vence hoje":"Renovação próxima",detail:"Vencimento: "+prettyDate(sub.due)+". Confira seu plano.",date:sub.due,tab:"Meu plano"});
 for(const a of open.filter(a=>a.day<=shift(day,7)))
   add({id:"appointment:"+a.id+":"+a.version,type:"appointment",title:kindLabels[a.kind],detail:prettyDate(a.day)+" às "+clockLabel(a.start)+(a.status==="scheduled"?" · Confirme na agenda":" · Confirmado"),date:a.day,tab:"Agenda"});
 for(const s of sessions.filter(s=>s.date>=shift(day,-30)&&s.date<=day))for(const i of s.items)if(i.feedback?.readAt)
   add({id:"feedback:"+s.id+":"+i.id+":"+i.feedback.readAt,type:"feedback",title:"Seu relato foi lido pela equipe",detail:i.name+" · "+prettyDate(s.date),date:s.date,tab:"Treino"});
 for(const n of extra)add(n);
 const order={appointment:0,renewal:1,assessment:2,evolution:3,rewards:3,training:4,feedback:5};
 return notices.sort((a,b)=>Number(a.read)-Number(b.read)||order[a.type]-order[b.type]||a.date.localeCompare(b.date)).slice(0,100);
}

export function evolutionNotices(summary:EvolutionSummary,event:EvolutionEvent|undefined,day:string):Omit<Notice,"read">[]{
 const result:Omit<Notice,"read">[]=[],recent=shift(day,-30);
 if(event&&event.day>=recent&&event.day<=day)result.push({id:"level:"+event.id,type:"evolution",title:event.mode==="correction"?"Seu nível foi atualizado":"Novo nível: "+levelLabels[event.to],detail:"Confira sua trajetória no Tribo Evolution.",date:event.day,tab:"Níveis"});
 for(const b of summary.badges)if(b.day&&b.day>=recent&&b.day<=day&&b.id!=="master")
   result.push({id:"evolution-badge:"+b.id+":"+b.day,type:"evolution",title:"Conquista: "+badgeLabels[b.id],detail:"Veja a conquista no seu perfil de níveis.",date:b.day,tab:"Níveis"});
 return result;
}

export function rewardNotices(rows:{id:string;version:number;title:string;status:string;day:string}[],day:string):Omit<Notice,"read">[]{
 return rows.filter(r=>r.day>=shift(day,-30)&&r.day<=day&&["approved","delivered","cancelled"].includes(r.status)).map(r=>({
   id:"reward:"+r.id+":"+r.version,type:"rewards",title:r.status==="approved"?"Recompensa aprovada":r.status==="delivered"?"Recompensa entregue":"Resgate cancelado",
   detail:r.title+(r.status==="approved"?" · combine a retirada com a recepção.":r.status==="cancelled"?" · pontos devolvidos.":" · confira seu histórico."),date:r.day,tab:"Rewards"
 }));
}
