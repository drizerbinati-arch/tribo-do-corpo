import {z} from "zod";
export const categories={
 expense:["Aluguel","Folha de pagamento","Água e energia","Internet e telefone","Manutenção de aparelhos","Limpeza","Materiais e produtos","Marketing","Impostos e taxas","Seguros","Equipamentos","Outras despesas"],
 income:["Venda de produtos","Taxa de matrícula","Avaliação avulsa","Aula avulsa","Outras receitas"]
} as const;
export const methods=["Pix","Dinheiro","Débito","Crédito","Transferência","Boleto","Outros"] as const;
export type Direction=keyof typeof categories;
export type Supplier={id:string;name:string;contact:string;document:string;notes:string;version:number};
export type FinanceEntry={id:string;direction:Direction;description:string;category:string;supplier_id:string|null;amount_cents:number;due:string;settled_on:string|null;method:string|null;cancelled:boolean;notes:string;series_id:string;installment:number;installments:number;version:number};
export type HistoryEvent={action:"create"|"edit"|"settle"|"reverse"|"cancel";created_at:string;snapshot:FinanceEntry};
const id=z.string().uuid();
const entryId=z.string().regex(/^[a-f0-9-]{36}:([1-9]|1[0-9]|2[0-4])$/i);
const version=z.number().int().positive();
export const day=z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine(s=>!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s);
const fields=z.object({
 direction:z.enum(["expense","income"]),description:z.string().trim().min(1).max(160),category:z.string().max(60),
 supplier_id:id.nullable(),amount_cents:z.number().int().min(1).max(100000000),due:day,notes:z.string().trim().max(1500)
});
const validCategory=(v:z.infer<typeof fields>)=>(categories[v.direction] as readonly string[]).includes(v.category)&&(v.direction==="expense"||v.supplier_id===null);
const supplier=z.object({id,name:z.string().trim().min(1).max(120),contact:z.string().trim().max(180),document:z.string().trim().max(100),notes:z.string().trim().max(1500)});
export const financeAction=z.discriminatedUnion("action",[
 fields.extend({action:z.literal("create"),id,installments:z.number().int().min(1).max(24)}),
 fields.extend({action:z.literal("edit"),id:entryId,version}),
 supplier.extend({action:z.literal("supplierCreate")}),
 supplier.extend({action:z.literal("supplierEdit"),version}),
 z.object({action:z.literal("settle"),id:entryId,version,date:day,method:z.enum(methods)}),
 z.object({action:z.literal("reverse"),id:entryId,version}),
 z.object({action:z.literal("cancel"),id:entryId,version})
]).refine(v=>(v.action!=="create"&&v.action!=="edit")||validCategory(v),"Categoria ou fornecedor incompatível.");
export function monthlyDate(first:string,offset:number){
 const d=new Date(first+"T12:00:00Z"),n=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+offset);
 d.setUTCDate(Math.min(n,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
 return d.toISOString().slice(0,10);
}
export function entryStatus(e:FinanceEntry,today:string){
 return e.cancelled?"Cancelado":e.settled_on?(e.direction==="expense"?"Pago":"Recebido"):e.due<today?"Vencido":e.due===today?"Vence hoje":"Em aberto";
}
export const cents=(n:number)=>Math.round(n*100);
export function parseMoney(value:string){
 const s=value.trim().replace(",",".");
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))return NaN;
 const [whole,dec=""]=s.split(".");return Number(whole)*100+Number(dec.padEnd(2,"0"));
}
