import {shift,weekdays,type Entry,type Student,type Plan,type Machine,type Session} from "./gym";
import type {Appointment} from "./appointments";
import type {User} from "./portable-auth";

export const areas=[
  ["Rotina",["Hoje","Recepção","Monitor","Agenda","Frequência","Tribo Access"]],
  ["Acompanhamento",["Alunos","Painel","Avaliações","Treinos","Tribo Evolution","Aparelhos","Mapa da academia"]],
  ["Academia",["Gestão","Financeiro","Tribo Pay","Relacionamento","Tribo Rewards","Clube VIP","Equipe"]],
  ["Comercial",["Tribo Connect","Tribo Sign","Tribo Store"]],
  ["Operação",["Mapa de calor","Manutenção","Tribo TV","Tribo Classes","Tribo Coach AI","Tribo Insights","Tribo Multi","Tribo Safe"]],
  ["Conta",["Perfil"]],
] as const;
export type Page=(typeof areas)[number][1][number];
export function canOpen(page:Page,profile:Pick<User,"role"|"isOwner">|null){
  if(!profile||profile.role==="student")return false;
  if(page==="Equipe"||page==="Tribo Safe")return profile.role==="admin"&&profile.isOwner;
  return profile.role==="admin"||["Hoje","Monitor","Alunos","Painel","Avaliações","Treinos","Agenda","Frequência","Tribo Evolution","Tribo Classes","Tribo Coach AI","Mapa da academia","Perfil"].includes(page);
}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function matchesSearch(text:string,query:string){
  const name=norm(text);
  return norm(query).split(/\s+/).every(key=>name.includes(key));
}
export function selectedStudent(students:Student[],id:string){
  return students.find(s=>s.id===id)??students.find(s=>!s.demo)??students[0];
}
export function initials(name:string){
  const p=name.trim().split(/\s+/);
  return ((p[0][0]||"")+(p.length>1?p.at(-1)?.[0]||"":"")).toLocaleUpperCase("pt-BR");
}
export function dailySummary(data:Entry[],day:string){
  const members=new Map(data.flatMap(e=>e.kind==="student"&&!e.demo?[[e.id,e] as const]:[]));
  const visits=new Map(Array.from({length:7},(_,i)=>[shift(day,i-6),new Set<string>()] as const));
  const planned=new Set<string>(),trained=new Set<string>(),weekday=weekdays(day);
  for(const e of data){
    if(!("studentId" in e)||!members.has(e.studentId))continue;
    if(e.kind==="checkin")visits.get(e.date)?.add(e.studentId);
    if(e.kind==="plan"&&e.days.includes(weekday))planned.add(e.studentId);
    if(e.kind==="session"&&e.date===day&&e.items.length&&e.items.every(x=>x.done))trained.add(e.studentId);
  }
  const series=Array.from(visits,([date,v])=>({date,count:v.size}));
  return {members,planned,trained,series,present:visits.get(day)!,total:series.reduce((a,v)=>a+v.count,0)};
}
export function liveAgenda(list:Appointment[],day:string,minute:number,professional?:string){
  return list.filter(a=>a.day===day&&(!professional||a.professionalId===professional)&&["scheduled","confirmed"].includes(a.status))
    .sort((a,b)=>Number(a.end<=minute)-Number(b.end<=minute)||a.start-b.start||a.studentName.localeCompare(b.studentName,"pt-BR"));
}

// Um aparelho pode constar em mais de um exercício. A prévia usa o primeiro pendente.
export function machineDirectory(
  machines:Pick<Machine,"id"|"name"|"area"|"status"|"icon"|"imageKey">[],
  occupied:string[],plan:Plan|undefined,session:Session|undefined,
  search:string,free:boolean,onlyPlan:boolean
){
  const busy=new Set(occupied);
  const completed=new Set(session?.planId===plan?.id?session?.items.filter(i=>i.done).map(i=>i.id):[]);
  const byMachine=new Map<string,Plan["exercises"]>();
  for(const e of plan?.exercises??[]){
    if(!e.machineId)continue;
    const group=byMachine.get(e.machineId)??[];
    group.push(e);
    byMachine.set(e.machineId,group);
  }
  const entries=machines.map(machine=>{
    const assigned=byMachine.get(machine.id)??[];
    const pending=assigned.find(e=>!completed.has(e.id));
    const state=busy.has(machine.id)?"Em uso":machine.status;
    const available=state==="Disponível";
    return {machine,assigned,preview:pending??assigned[0],finished:assigned.length>0&&!pending,state,available};
  });
  const linked=entries.filter(m=>m.assigned.length).length;
  const rows=entries.filter(m=>(!free||m.available)&&(!onlyPlan||!linked||m.assigned.length>0)
    &&matchesSearch([m.machine.name,m.machine.area,...m.assigned.map(e=>e.name)].join(" "),search));
  const priority=(m:typeof rows[number])=>!m.assigned.length?2:m.finished?1:0;
  rows.sort((a,b)=>Number(b.available)-Number(a.available)||priority(a)-priority(b)||
    a.machine.name.localeCompare(b.machine.name,"pt-BR",{numeric:true}));
  return {rows,available:entries.filter(m=>m.available).length,linked};
}
