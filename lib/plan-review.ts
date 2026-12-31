import {onScale,rangeLabel,settingText,validSetting,type Student,type Entry,type Machine,type Plan,type Specs} from "./gym";

type Exercise=Plan["exercises"][number];
export function conflicts(ex:Exercise,machine:Pick<Machine,"specs">|undefined){
 if(!ex.machineId)return [];
 if(!machine)return ["Aparelho fora do cadastro. Escolha outro aparelho ou peso livre."];
 const s=machine.specs;
 const issues=(ex.settings??[]).filter(x=>!validSetting(x,s)).map(x=>{
  const current=s?.adjust.find(a=>a.part===x.part);
  return settingText(x)+" · "+(current?"escala atual "+rangeLabel(current,current.unit):"regulagem removida");
 });
 if(s?.load&&!onScale(ex.kg,s.load))issues.unshift("Carga de "+String(ex.kg).replace(".",",")+" kg fora da escala "+rangeLabel(s.load,"kg"));
 return issues;
}

export function auditPlans(data:Entry[],change?:{id:string;specs?:Specs}){
 const learners=new Map<string,Student>(),machines=new Map<string,Machine>();
 const items:{student:Student;plan:Plan;ex:Exercise;machine?:Machine;issues:string[];added:boolean}[]=[];
 for(const entry of data){
  if(entry.kind==="student"&&!entry.demo)learners.set(entry.id,entry);
  if(entry.kind==="machine")machines.set(entry.id,entry);
 }
 for(const plan of data){
  if(plan.kind!=="plan")continue;
  const student=learners.get(plan.studentId);
  if(!student)continue;
  for(const ex of plan.exercises){
   if(!ex.machineId||change&&change.id!==ex.machineId)continue;
   const machine=machines.get(ex.machineId);
   const issues=conflicts(ex,change??machine);
   if(issues.length)items.push({student,plan,ex,machine,issues,added:!!change&&!conflicts(ex,machine).length});
  }
 }
 return items.sort((a,b)=>a.student.name.localeCompare(b.student.name,"pt-BR")||a.plan.name.localeCompare(b.plan.name,"pt-BR"));
}
export function counts(rows:ReturnType<typeof auditPlans>){
 const plans=new Set(rows.map(x=>x.plan.id)).size;
 const students=new Set(rows.map(x=>x.student.id)).size;
 return plans+(plans===1?" ficha":" fichas")+" · "+students+(students===1?" aluno":" alunos");
}
