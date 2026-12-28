import {z} from "zod";
import {dims,foldSites,postureSites,protocols,bodyRegions,type Assessment,type CustomMeasurement,type FoldKey} from "./gym";
import {composition,parseReading} from "./assessment";
export const assessmentSteps=["Composição","Medidas","Dobras e postura","Acompanhamento","Revisão"] as const;
const reading=z.string().max(9);
const foldKey=z.enum(foldSites.map(x=>x[0]) as [FoldKey,...FoldKey[]]);
export const assessmentDraftSchema=z.object({
 date:z.string().max(10),method:z.string().max(1500),readings:z.record(z.string().max(160),reading).refine(x=>Object.keys(x).length<=43),
 custom:z.array(z.object({id:z.string().uuid(),label:z.string().trim().min(1).max(90),region:z.enum(bodyRegions.map(x=>x[0]) as [(typeof bodyRegions)[number][0],...(typeof bodyRegions)[number][0][]]),value:z.number().positive().max(600).nullable()})).max(30).refine(x=>new Set(x.map(m=>m.id)).size===x.length),
 protocol:z.enum(protocols),foldSelection:z.array(foldKey).max(9).refine(x=>new Set(x).size===x.length),
 foldReadings:z.record(foldKey,reading),
 posture:z.object({Frontal:z.string().max(1500),Lateral:z.string().max(1500),Posterior:z.string().max(1500)}),
 evaluator:z.string().max(90),notes:z.string().max(1500),nextDate:z.string().max(10),
 step:z.number().int().min(0).max(4),selected:z.string().max(160),measureMode:z.enum(["guided","body","list"]),bodyView:z.enum(["front","back"])
}).superRefine((v,ctx)=>{
 const allowed=new Set([...composition.map(x=>x[0]),...dims.map(x=>x[0]),...v.custom.map(x=>x.id)]);
 if(Object.keys(v.readings).some(k=>!allowed.has(k))||[...allowed].some(k=>!(k in v.readings)))ctx.addIssue({code:z.ZodIssueCode.custom,message:"Medida inválida"});
});
export type AssessmentDraft=z.infer<typeof assessmentDraftSchema>;
export type DraftReceipt={revision:number;baseVersion:number;updatedAt:string;data:AssessmentDraft};
export type AssessmentIssue={field:string;text:string;tab:number};
const exactDay=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export const measurementSpecs=[...composition,...dims.map(([key,label])=>[key,label,"cm",600] as const)];
export function readingValid(raw:string|undefined,max:number,allowZero=false){
 const n=parseReading(raw??"");return n!==null&&Number.isFinite(n)&&n>=(allowZero?0:.01)&&n<=max;
}
export function validateAssessment(d:AssessmentDraft,studentId:string,existing:Assessment[],day:string,exclude?:string):AssessmentIssue[]{
 const issues:AssessmentIssue[]=[];
 const add=(field:string,text:string,tab:number)=>issues.push({field,text,tab});
 if(!exactDay(d.date)||d.date>day)add("date","Informe uma data de avaliação válida, até hoje.",0);
 else if(existing.some(x=>x.id!==exclude&&x.studentId===studentId&&x.date===d.date))add("date","Já existe uma avaliação neste dia. Escolha outra data ou abra a ficha existente.",0);
 const specs=[...measurementSpecs,...d.custom.map(m=>[m.id,m.label,"cm",600] as const)];
 for(const [key,label,,max] of specs){
  const n=parseReading(d.readings[key]??"");
  if(key==="weight"&&n===null)add(key,"Informe o peso corporal para salvar a avaliação.",0);
  else if(n!==null&&!readingValid(d.readings[key],max,key==="fat"))add(key,label+" deve ficar entre "+(key==="fat"?"0":"0,01")+" e "+max+", com até duas casas decimais.",composition.some(([k])=>k===key)?0:1);
 }
 const muscle=parseReading(d.readings.muscle??""),weight=parseReading(d.readings.weight??"");
 if(readingValid(d.readings.muscle,600)&&readingValid(d.readings.weight,600)&&muscle!>weight!)add("muscle","A massa muscular não pode ultrapassar o peso corporal.",0);
 for(const k of d.foldSelection){const n=parseReading(d.foldReadings[k]??"");if(n!==null&&!readingValid(d.foldReadings[k],100))add("fold-"+k,"Informe uma dobra entre 0,01 e 100 mm, com até duas casas decimais.",2)}
 if(d.nextDate&&(!exactDay(d.nextDate)||d.nextDate<=d.date))add("nextDate","Escolha uma reavaliação posterior à data desta ficha.",3);
 return issues.sort((a,b)=>a.tab-b.tab);
}
export function assessmentFromDraft(d:AssessmentDraft,studentId:string,id:string):Assessment{
 const numeric=(k:string)=>parseReading(d.readings[k]??"");
 return {kind:"assessment",id,studentId,date:d.date,method:d.method.trim(),weight:numeric("weight")!,muscle:numeric("muscle"),fat:numeric("fat"),height:numeric("height"),evaluator:d.evaluator.trim()||undefined,nextDate:d.nextDate||null,notes:d.notes.trim(),measures:Object.fromEntries(dims.map(([k])=>[k,numeric(k)])),protocol:d.protocol,foldSelection:d.foldSelection,folds:Object.fromEntries(d.foldSelection.map(k=>[k,parseReading(d.foldReadings[k]??"")])),posture:d.posture,customMeasures:d.custom.map(m=>({...m,value:numeric(m.id)}))};
}
export function draftFingerprint(d:AssessmentDraft){
 // UI navigation alone is not an unsaved change.
 const {step:_,selected:__,measureMode:___,bodyView:____,...content}=d;
 return JSON.stringify(content);
}
export const draftTarget=(id?:string|null)=>id?"edit:"+id:"new";
export const pairedMeasurements=[["armR","armL","Braços"],["thighR","thighL","Coxas"],["calfR","calfL","Panturrilhas"]] as const;
export function measurementGroup(region:string){
 if(["armR","armL","forearmR","forearmL","shoulderR","shoulderL"].includes(region))return "Membros superiores";
 if(["thighR","thighL","calfR","calfL"].includes(region))return "Membros inferiores";
 return region==="other"?"Outras medidas":"Tronco";
}
export function quickDate(day:string,days:number){
 if(!exactDay(day))return "";const date=new Date(day+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);
}
