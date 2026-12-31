import {z} from "zod";
import {day,methods} from "./finance";
export const suitePages=["Tribo Connect","Tribo Sign","Tribo Insights","Tribo Store","Tribo Classes","Tribo Coach AI","Tribo Safe","Tribo Multi"] as const;
export type SuitePage=typeof suitePages[number];
export const suiteModules=["connect","sign","insights","store","classes","coach","safe","multi"] as const;
export type SuiteModule=typeof suiteModules[number];
export const suiteNames:Record<SuiteModule,SuitePage>={connect:"Tribo Connect",sign:"Tribo Sign",insights:"Tribo Insights",store:"Tribo Store",classes:"Tribo Classes",coach:"Tribo Coach AI",safe:"Tribo Safe",multi:"Tribo Multi"};
export const moduleFor=(page:string)=>suiteModules.find(m=>suiteNames[m]===page);
export const stageLabels={new:"Interessados",contact:"Contato",trial:"Experimental",proposal:"Proposta",won:"Matriculados",lost:"Encerrados"} as const;
export const stageOrder=["new","contact","trial","proposal","won","lost"] as const;
const uid=z.string().uuid(),sid=z.string().min(1).max(160),name=z.string().trim().min(2).max(90),note=z.string().trim().max(2000),version=z.number().int().positive(),unit=uid.nullable(),date=day.nullable();
const leadFields={name,email:z.union([z.string().trim().email().max(254),z.literal("")]),phone:z.string().trim().regex(/^[+0-9 ()-]{0,25}$/),contactAllowed:z.boolean(),source:z.string().trim().max(90),stage:z.enum(["new","contact","trial","proposal","lost"]),nextContact:date,trialDay:date,notes:note,unitId:unit};
export const suiteAction=z.discriminatedUnion("action",[
 z.object({action:z.literal("leadCreate"),id:uid,...leadFields}),
 z.object({action:z.literal("leadEdit"),id:uid,version,...leadFields}),
 z.object({action:z.literal("leadMove"),id:uid,version,stage:leadFields.stage}),
 z.object({action:z.literal("enroll"),id:uid,version,offerId:sid,due:day,confirmed:z.literal(true)}),
 z.object({action:z.literal("followup"),id:uid,studentId:sid,note:note.min(3),day:date}),
 z.object({action:z.literal("contractCreate"),id:uid,studentId:sid,title:name,body:z.string().trim().min(40).max(24000),enrollment:z.boolean()}),
 z.object({action:z.literal("contractVoid"),id:uid,reason:note.min(5)}),
 z.object({action:z.literal("contractSign"),id:uid,hash:z.string().regex(/^[a-f0-9]{64}$/),name,confirmed:z.literal(true),password:z.string().min(1).max(128)}),
 z.object({action:z.literal("productCreate"),photo:z.string().max(260000).optional(),id:uid,sku:z.string().trim().min(1).max(40),name,priceCents:z.number().int().min(1).max(10000000),minStock:z.number().int().min(0).max(1000000)}),
 z.object({action:z.literal("productEdit"),photo:z.string().max(260000).optional(),id:uid,version,name,priceCents:z.number().int().min(1).max(10000000),minStock:z.number().int().min(0).max(1000000),active:z.boolean()}),
 z.object({action:z.literal("stock"),id:uid,productId:uid,quantity:z.number().int().min(-1000000).max(1000000).refine(n=>n!==0),reason:note.min(3)}),
 z.object({action:z.literal("sale"),id:uid,productId:uid,studentId:sid.nullable(),unitId:unit,quantity:z.number().int().min(1).max(1000),priceCents:z.number().int().min(1).max(10000000),method:z.enum(methods),confirmed:z.literal(true)}),
 z.object({action:z.literal("saleReturn"),id:uid,saleId:uid,reason:note.min(5),restock:z.boolean(),method:z.enum(methods),confirmed:z.literal(true)}),
 z.object({action:z.literal("classCreate"),id:uid,name,day,start:z.number().int().min(0).max(1439),end:z.number().int().min(1).max(1440),capacity:z.number().int().min(1).max(200),unitId:unit,teacherId:sid}),
 z.object({action:z.literal("classCancel"),id:uid}),
 z.object({action:z.literal("classFinish"),id:uid}),
 z.object({action:z.literal("book"),id:uid,studentId:sid.optional()}),
 z.object({action:z.literal("unbook"),id:uid,studentId:sid.optional()}),
 z.object({action:z.literal("classAttendance"),id:uid,studentId:sid,status:z.enum(["attended","missed"])}),
 z.object({action:z.literal("unitCreate"),id:uid,name,address:z.string().trim().max(200)}),
 z.object({action:z.literal("unitStatus"),id:uid,active:z.boolean()}),
 z.object({action:z.literal("assignUnit"),studentId:sid,unitId:unit}),
 z.object({action:z.literal("coachSuggest"),focus:z.enum(["Geral","Superiores","Inferiores"]),count:z.number().int().min(3).max(6),useAI:z.boolean()}),
 z.object({action:z.literal("coachPublish"),id:uid,studentId:sid,name,focus:z.enum(["Geral","Superiores","Inferiores"]),days:z.array(z.number().int().min(0).max(6)).min(1).max(7),minutes:z.number().int().min(10).max(120),items:z.array(z.object({key:z.string().max(30),sets:z.number().int().min(1).max(10),reps:z.string().trim().min(1).max(20),kg:z.number().min(0).max(500),rest:z.number().int().min(15).max(600)})).min(1).max(10),reviewed:z.literal(true)})
]);
export const coachCatalog=[
 {key:"legPress",name:"Leg press",area:"Inferiores"},{key:"extension",name:"Cadeira extensora",area:"Inferiores"},{key:"curl",name:"Mesa flexora",area:"Inferiores"},{key:"calves",name:"Elevação de panturrilha",area:"Inferiores"},
 {key:"row",name:"Remada sentada",area:"Superiores"},{key:"pulldown",name:"Puxada frontal",area:"Superiores"},{key:"press",name:"Supino máquina",area:"Superiores"},{key:"curlArm",name:"Rosca de bíceps",area:"Superiores"},{key:"triceps",name:"Tríceps na polia",area:"Superiores"},{key:"raise",name:"Elevação lateral",area:"Superiores"},{key:"bridge",name:"Ponte de glúteos",area:"Inferiores"},{key:"squat",name:"Agachamento assistido",area:"Inferiores"}
] as const;
export const coachCandidates=(focus:string)=>coachCatalog.filter(c=>focus==="Geral"||c.area===focus);
export function localCoach(focus:string,count:number){const candidates=coachCandidates(focus);if(focus==="Geral")return ["legPress","row","curl","press","calves","pulldown"].slice(0,count);return candidates.slice(0,count).map(c=>c.key)}
export const suiteMoney=(n:number)=>((Number(n)||0)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
