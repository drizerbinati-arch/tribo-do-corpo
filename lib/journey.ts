import type {Entry,Session,Student,Plan,Assessment} from "./gym";
import type {TeacherLink} from "./teacher-links";
import {exerciseKey} from "./training";
export type Marker={id:string;visit:string|null;guided:string|null;account:boolean;direction:"entry"|"exit"|null;equipment:boolean;subscription?:{status:string;due:string}|null};
export type Note={id:string;at:string;author:string;body:string};
export type Snapshot={students:Marker[];notes:Note[];day:string};
export const complete=(s:Session)=>s.items.length>0&&s.items.every(e=>e.done);
export function byStudent(data:Entry[],day:string){
 const out=new Map<string,{checks:Set<string>;plans:Plan[];assess:Assessment[];sessions:Session[]}>();
 for(const e of data){
  if(!("studentId" in e)||("date" in e&&e.date>day))continue;
  const r=out.get(e.studentId)??{checks:new Set<string>(),plans:[],assess:[],sessions:[]};
  if(e.kind==="checkin")r.checks.add(e.date);
  if(e.kind==="assessment")r.assess.push(e);
  if(e.kind==="session")r.sessions.push(e);
  if(e.kind==="plan")r.plans.push(e);
  out.set(e.studentId,r);
 }
 for(const r of out.values()){
  r.sessions.sort((a,b)=>b.date.localeCompare(a.date));
  r.assess.sort((a,b)=>a.date.localeCompare(b.date));
 }
 return out;
}
export function journey(student:Student,index:ReturnType<typeof byStudent>,teachers:TeacherLink[],m:Marker|undefined,admin:boolean,day:string){
 const {checks,plans,assess,sessions}=index.get(student.id)??{checks:new Set<string>(),plans:[],assess:[],sessions:[]};
 const coaches=teachers.filter(t=>t.enabled&&t.activated&&t.studentIds.includes(student.id));
 const finished=sessions.filter(complete);
 const sub=admin?m?.subscription??student.membership:undefined;
 const contract=!!(m?.subscription||student.membership?.plan?.trim());
 const steps=[
  {key:"register",title:"Cadastro",ok:true},
  ...(admin?[{key:"plan",title:"Plano contratado",ok:contract}]:[]),
  {key:"link",title:"Professor vinculado",ok:coaches.length>0},
  {key:"assessment",title:"Avaliação inicial",ok:assess.length>0},
  {key:"training",title:"Ficha de treino",ok:plans.length>0},
  {key:"portal",title:"Acesso ao portal",ok:!!m?.visit},
  {key:"guided",title:"Treino acompanhado",ok:!!m?.guided}
 ];
 const remaining=steps.filter(x=>!x.ok);
 const latest=assess.at(-1);
 const review=plans.find(p=>p.reviewDate&&p.reviewDate<=day);
 const evaluation=!!latest?.nextDate&&latest.nextDate<=day;
 const alerts=sessions.flatMap(s=>s.items.filter(i=>i.feedback&&!i.feedback.readAt));
 const pain=alerts.some(i=>i.feedback?.level==="Dor ou desconforto");
 const novice=!m?.guided&&finished.length<3;
 const presence=m?.direction==="exit"?"Saída registrada":m?.equipment?"Em aparelho":m?.direction==="entry"?"Entrada sem saída":checks.has(day)?"Check-in hoje":"";
 const inGym=!!presence&&m?.direction!=="exit";
 const action=pain?"Ver desconforto":alerts.length?"Ler relato":inGym&&novice?"Orientar aluno":evaluation?"Reavaliar":review?"Revisar treino":remaining[0]?.title||"Em dia";
 return {student,checks,plans,assess,sessions,finished,coaches,sub,steps,remaining,latest,review,evaluation,alerts,pain,novice,presence,inGym,action,
  priority:pain?0:inGym&&novice?1:alerts.length?2:inGym?3:evaluation||review?4:remaining.length?5:6};
}
// Compare somente séries concluídas do mesmo movimento no mesmo aparelho.
export function reviewLoad(sessions:Session[],exercise:Plan["exercises"][number]){
 const results=sessions.map(s=>s.items.find(i=>i.done&&exerciseKey(i)===exerciseKey(exercise))).filter(i=>!!i);
 const recent=results.slice(0,3);
 if(!recent.length)return "";
 if(recent.some(i=>i.feedback?.level==="Dor ou desconforto"))return "Rever desconforto antes da próxima sessão";
 if(recent.filter(i=>["Difícil","Muito difícil"].includes(i.feedback?.level||"")).length>=2)return "Dificuldade em mais de uma sessão";
 if(recent.length>=2&&recent.slice(0,2).every(i=>["Fácil","Muito fácil"].includes(i.feedback?.level||"")&&i.sets>=exercise.sets&&i.kg>=exercise.kg&&/^\d+$/.test(i.reps)&&Number(i.reps)>=Number(exercise.reps)))return "Avaliar progressão com o professor";
 return "";
}
