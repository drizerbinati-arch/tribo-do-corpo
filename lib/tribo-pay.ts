import {z} from "zod";
import {day,monthlyDate} from "./finance";
export const invoiceId=z.string().uuid();
const id=z.string().min(1).max(160);
const version=z.number().int().positive();
const amount=z.number().int().min(1).max(10000000);
export type PaySettings={pixKey:string;merchant:string;city:string;version:number};
export type GatewayState="queued"|"creating"|"unknown"|"ready"|"confirmed"|"review"|"received"|"sandbox_received"|"cancelled";
export type Invoice={gatewayMode?:"sandbox"|"production"|null;gatewayState?:GatewayState|null;gatewayMessage?:string;remoteId?:string|null;externalReference?:string|null;qrExpiresAt?:string|null;netCents?:number|null;id:string;studentId:string;studentName:string;due:string;nextDue:string;amountCents:number;txid:string;pixPayload:string;merchant:string;status:"open"|"paid"|"cancelled";version:number;createdAt:string;paidOn:string|null;bankReference?:string|null;closedAt:string|null;cancelReason:string|null};
export type PayStudent={id:string;name:string;plan:string;due:string;nextDue:string;amountCents:number;status:string;ready:boolean;asaasCustomer?:string;asaasName?:string};
export const pixKey=z.string().trim().max(77).refine(s=>/^(\d{11}|\d{14}|\+[1-9]\d{7,14}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,})$/i.test(s),"Chave Pix inválida");
export const pixText=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9 .&'/-]/g,"").trim();
export const payAction=z.discriminatedUnion("action",[
 z.object({action:z.literal("settings"),pixKey,currentPassword:z.string().min(1).max(128),merchant:z.string().trim().min(1).max(80),city:z.string().trim().min(1).max(80),version:z.number().int().nonnegative()}),
 z.object({action:z.literal("issue"),studentId:id,due:day,nextDue:day,amountCents:amount,provider:z.enum(["manual","asaas"]).default("manual")}),
 z.object({action:z.literal("settle"),id:invoiceId,version,paidOn:day,amountCents:amount,bankReference:z.string().trim().regex(/^[Ee][0-9]{8}[0-9A-Za-z]{23}$/),confirmed:z.literal(true)}),
 z.object({action:z.literal("linkCustomer"),studentId:id,customerId:z.string().regex(/^cus_[A-Za-z0-9]{1,100}$/),confirmed:z.literal(true),currentPassword:z.string().min(1).max(128)}),
 z.object({action:z.literal("syncGateway"),id:invoiceId}),
 z.object({action:z.literal("cancel"),id:invoiceId,version,reason:z.string().trim().min(5).max(250)})
]);
export function pixCRC16(s:string){
 let crc=0xffff;for(const b of new TextEncoder().encode(s)){crc^=b<<8;for(let i=0;i<8;i++)crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xffff}return crc.toString(16).toUpperCase().padStart(4,"0");
}
function tlv(id:string,value:string){const n=new TextEncoder().encode(value).length;if(n>99)throw Error("Campo Pix excede o tamanho.");return id+String(n).padStart(2,"0")+value}
// BR Code estático: campos e CRC conforme manual de iniciação do Pix (BCB).
export function pixPayload(settings:Pick<PaySettings,"pixKey"|"merchant"|"city">,cents:number,txid:string){
 const key=pixKey.parse(settings.pixKey),name=pixText(settings.merchant),city=pixText(settings.city);
 if(!name||name.length>25||!city||city.length>15||!/^[A-Za-z0-9]{1,25}$/.test(txid)||!amount.safeParse(cents).success)throw Error("Confira nome, cidade, valor e identificador Pix.");
 const prefix=tlv("00","01")+tlv("26",tlv("00","br.gov.bcb.pix")+tlv("01",key))+tlv("52","0000")+tlv("53","986")+tlv("54",(cents/100).toFixed(2))+tlv("58","BR")+tlv("59",name)+tlv("60",city)+tlv("62",tlv("05",txid))+"6304";
 return prefix+pixCRC16(prefix);
}
export const nextBilling=(due:string,period?:string)=>monthlyDate(due,period==="Anual"?12:period==="Trimestral"?3:1);
export const moneyCents=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
