import {z} from "zod";
import {shift} from "./gym";
export const accessPattern=/^TA1-[a-f0-9]{64}$/;
export const accessCode=z.string().regex(accessPattern);
export const direction=z.enum(["entry","exit"]);
export const accessAction=z.discriminatedUnion("action",[
 z.object({action:z.literal("token")}),
 z.object({action:z.literal("scan"),code:accessCode,direction}),
 z.object({action:z.literal("manual"),studentId:z.string().min(1).max(160),direction,confirmed:z.literal(true),reason:z.string().trim().min(5).max(200)}),
 z.object({action:z.literal("settings"),blockOverdue:z.boolean(),graceDays:z.number().int().min(0).max(30),version:z.number().int().nonnegative()}),
 z.object({action:z.literal("deviceCreate"),currentPassword:z.string().min(1).max(128),label:z.string().trim().min(2).max(60),direction}),
 z.object({action:z.literal("deviceRevoke"),id:z.string().uuid()})
]);
export type AccessPolicy={blockOverdue:boolean;graceDays:number;version:number};
export type AccessMembership={status?:string;due?:string|null};
export function entryDecision(m:AccessMembership|undefined,enabled:boolean,policy:AccessPolicy,day:string){
 if(!enabled)return {allowed:false,reason:"disabled"};
 if(!m||!["Ativo","Pendente","Pausado"].includes(m.status||"")||!m.due||!/^\d{4}-\d{2}-\d{2}$/.test(m.due)||!Number.isFinite(Date.parse(m.due)))return {allowed:false,reason:"noPlan"};
 if(m.status==="Pausado")return {allowed:false,reason:"paused"};
 const late=m.due<day,pending=m.status==="Pendente";
 if(policy.blockOverdue&&(m.due<shift(day,-policy.graceDays)||pending))return {allowed:false,reason:"overdue"};
 return {allowed:true,reason:late||pending?"financialWarning":"ok"};
}
export const decisionLabels:Record<string,string>={ok:"Acesso registrado",enrollmentPending:"Matrícula pendente de aceite e primeiro pagamento",financialWarning:"Entrada registrada · regularize o plano",disabled:"Acesso do aluno desativado",noPlan:"Plano não configurado ou divergente",paused:"Plano pausado",overdue:"Plano pendente ou vencido",invalid:"QR inválido, expirado ou já utilizado",alreadyInside:"Entrada já registrada; registre a saída primeiro",notInside:"Nenhuma entrada em aberto",notFound:"Aluno não encontrado"};
export type AccessDecision={allowed:boolean;reason:string;studentName?:string;direction:"entry"|"exit";at:string};
export type AccessVisit={id:string;studentId:string;studentName:string;enteredAt:string;exitedAt:string|null};
export type AccessEvent={id:string;studentName:string|null;direction:"entry"|"exit";source:string;allowed:boolean;reason:string;at:string};
