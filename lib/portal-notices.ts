import {prettyDate,shift,weekdays,type Entry,type Plan,type Assessment,type Session} from "./gym";
import type {Subscription} from "./club";
import {clockLabel,kindLabels,type AppointmentKind} from "./appointments";
export type NoticeTab="Treino"|"Agenda"|"Meu plano"|"Evolução";
export type Notice={id:string;type:"training"|"assessment"|"renewal"|"appointment"|"feedback";title:string;detail:string;date:string;tab:NoticeTab;read:boolean};
export type NoticeAppointment={id:string;day:string;start:number;end:number;kind:AppointmentKind;status:string;version:number};
export function buildNotices(data:Entry[],sub:Subscription|undefined,appointments:NoticeAppointment[],day:string,minute:number,read:Set<string>=new Set()):Notice[]{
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
 const order={appointment:0,renewal:1,assessment:2,training:3,feedback:4};
 return notices.sort((a,b)=>Number(a.read)-Number(b.read)||order[a.type]-order[b.type]||a.date.localeCompare(b.date)).slice(0,100);
}
