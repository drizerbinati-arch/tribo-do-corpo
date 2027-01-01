import {z} from "zod";
import {levelLabels,type Level} from "./evolution";
export const tenderMethods=["Dinheiro","Pix","Débito","Crédito"] as const;
export const labels={pending:"Aguardando pagamento",open:"Na comanda",paid:"Em preparação",ready:"Pronto para retirada",done:"Entregue",cancelled:"Cancelado",returned:"Devolvido"};
export type Stage=keyof typeof labels;
export const channelLabels={counter:"Balcão",pickup:"Retirada",pix:"Pix no portal",tab:"Comanda"};
export type Channel=keyof typeof channelLabels;
const key=z.string().trim().min(1).max(160),uid=z.string().uuid(),positive=z.number().int().min(1).max(10000000),money=z.number().int().min(0).max(10000000),percent=money.max(90);
const rules=z.object({vip:percent,birthday:percent,beginner:percent,junior:percent,experienced:percent,master:percent,points:money.max(10)});
export const defaults:Rules={vip:0,birthday:0,beginner:0,junior:0,experienced:0,master:0,points:0};
export type Rules=z.infer<typeof rules>;
export type Product={id:string;name:string;category:string;price:number;sku:string;available:number;promo:number;points:number;image?:string;stock?:number;min?:number;cost?:number;vendor?:string;active:boolean;version:number};
export type Customer={id:string;name:string;level:Level;vip:boolean;birthday:boolean;balance:number;credit:number;used:number;active:boolean};
export type Line={product:string;qty:number;redeem:boolean};
export type Item=Line&{name:string;price:number;discount:number;sum:number;points:number};
export type Payment={method:typeof tenderMethods[number];amount:number};
export type Order={id:string;student:string|null;name:string;stage:Stage;channel:Channel;day:string;items:Item[];total:number;spent:number;earned:number;discount:number;pix?:string;paid?:string;tender?:Payment[];group?:string;reason?:string;allocations?:{id:string;code:string|null;qty:number}[]};
export type Shop={admin:boolean;owner?:boolean;day:string;products:Product[];customers:Customer[];orders:Order[];favorites:string[];rules:Rules;version:number;rewards:boolean;pix:boolean;lots:{id:string;code:string;expires:string;qty:number}[];vendors:{id:string;name:string}[];shift?:{id:string;opening:number;opened:string;cash:number;net:number};history:{id:string;name:string;opened:string;closed?:string;counted:number;expected:number}[];stats?:{today:number;month:number;profit:number;orders:number;best:{name:string;qty:number}[]}};
export function benefit(c:Customer|undefined,r:Rules){
 const list:[string,number][]=[["Preço de tabela",0]];
 if(c?.active)list.push([levelLabels[c.level],r[c.level]||0],["VIP",c.vip?r.vip:0]);
 if(c?.birthday)list.push(["Aniversário",r.birthday]);
 return list.reduce((a,b)=>b[1]>a[1]?b:a);
}
export const discounted=(price:number,pct:number)=>Math.max(1,Math.round(price*(100-pct)/100));
export function quote(products:Product[],customer:Customer|undefined,rules:Rules,lines:Line[],rewards:boolean){
 const [label,percent]=benefit(customer,rules);
 let discount=0,total=0,spent=0,coupon=false;const seen=new Set<string>();
 const items=lines.map(l=>{
  const p=products.find(p=>p.id===l.product);
  if(!p||!p.active||seen.has(l.product))throw Error("Confira os produtos do carrinho.");
  seen.add(l.product);
  if(l.qty>p.available)throw Error("Estoque insuficiente para "+p.name+".");
  if(l.redeem&&(!customer||!rewards||!p.points))throw Error("Resgate indisponível para "+p.name+".");
  const applied=l.redeem?0:Math.max(percent,p.promo);
  if(label==="Aniversário"&&applied>p.promo)coupon=true;
  const sum=l.redeem?0:discounted(p.price,applied)*l.qty,points=l.redeem?p.points*l.qty:0;
  const cut=l.redeem?0:p.price*l.qty-sum;
  discount+=cut;total+=sum;spent+=points;
  return {...l,name:p.name,price:p.price,sum,points,discount:cut};
 });
 if(spent>0&&spent>(customer?.balance??0))throw Error("Saldo de pontos insuficiente.");
 if(total>10000000||discount>100000000||spent>100000000)throw Error("Divida a compra em pedidos menores.");
 const earned=customer&&rewards?Math.floor(total/100)*rules.points:0;
 return {items,discount,total,spent,earned,coupon};
}
const line=z.object({product:uid,qty:positive.max(1000),redeem:z.boolean()});
const payment=z.object({method:z.enum(tenderMethods),amount:positive});
const collection={payments:z.array(payment).max(2).default([]),reference:z.string().trim().max(64).toUpperCase().default(""),confirmed:z.boolean().default(false)};
const base={id:uid};
export const request=z.discriminatedUnion("action",[
 z.object({action:z.literal("lookup"),code:uid}),
 z.object({...base,action:z.literal("favorite"),product:uid,enabled:z.boolean()}),
 z.object({...base,action:z.literal("open"),opening:money}),
 z.object({...base,action:z.literal("close"),shift:uid,counted:z.number().int().min(0).max(1000000000)}),
 z.object({...base,action:z.literal("rules"),rules,version:money}),
 z.object({...base,action:z.literal("limit"),student:key,credit:money}),
 z.object({...base,action:z.literal("details"),product:uid,category:key.max(48),cost:money,promo:percent,points:money.max(1000000),vendor:key.nullable(),version:positive}),
 z.object({...base,action:z.literal("inventory"),product:uid,version:positive,qty:z.number().int().min(-1000000).max(1000000).refine(n=>n!==0),code:key.max(50).optional(),expires:z.string().date().optional(),reason:key.min(3)}),
 z.object({...base,action:z.literal("order"),channel:z.enum(["tab","counter","pix","pickup"]),student:key.nullable(),unit:uid.nullable().optional(),lines:z.array(line).min(1).max(50),total:money,spent:z.number().int().min(0).max(100000000),earned:money.max(10000000),...collection}),
 z.object({...base,action:z.literal("settle"),orders:z.array(uid).min(1).max(200),...collection}),
 z.object({...base,action:z.literal("status"),order:uid,stage:z.enum(["ready","done","cancelled","returned"]),reason:key.min(3).optional(),restock:z.boolean().default(false),...collection})
]);
export type Action=z.infer<typeof request>;
