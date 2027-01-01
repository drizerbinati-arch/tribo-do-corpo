import type {PoolClient} from "pg";
import {membership} from "./academy-account";
import {nextBilling} from "./tribo-pay";
import {activateEnrollment} from "./suite-enrollment";
import {today} from "./gym";
export class PayFault extends Error{constructor(message:string,readonly status=409){super(message)}}
export type PayRow={student_id:string;due:string;next_due:string;amount_cents:number;status:string;version:number;txid:string};
export async function auditPay(c:PoolClient,owner:string,id:string,actor:string,action:string,details=""){await c.query("INSERT INTO pay_events(owner,invoice_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5)",[owner,id,actor,action,details])}
export async function settlePay(c:PoolClient,owner:string,id:string,inv:PayRow,actor:string,paidOn:string,amount:number,ref:string,source:"manual"|"asaas"){
 if(inv.status!=="open"||paidOn>today()||amount!==inv.amount_cents)throw new PayFault("Valor, situação ou data incompatíveis.");
 const m=await membership(c,owner,inv.student_id,true);
 if(!m?.m||!m.consistent||m.m.status==="Pausado"||m.m.due!==inv.due||Math.round(m.m.fee*100)!==inv.amount_cents||nextBilling(inv.due,m.period)!==inv.next_due)throw new PayFault("Plano alterado; revise o recebimento com o financeiro.");
 if((await c.query("SELECT 1 FROM pay_invoices WHERE owner=$1 AND bank_reference=$2 UNION ALL SELECT 1 FROM store_tenders WHERE owner=$1 AND reference=$2",[owner,ref])).rowCount)throw new PayFault("Referência já conciliada.");
 const receipt={kind:"payment",id:"payment:renew:"+inv.student_id+":"+inv.due,studentId:inv.student_id,amount:inv.amount_cents/100,method:"Pix",date:paidOn,reference:"Tribo Pay "+inv.txid+(source==="asaas"?" · Asaas":"")+" · Vencimento "+inv.due+" · Próximo "+inv.next_due};
 if(!(await c.query("INSERT INTO club_records(owner,id,payload) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[owner,receipt.id,JSON.stringify(receipt)])).rowCount)throw new PayFault("Já existe recebimento para este vencimento.");
 m.student.membership={...m.m,status:"Ativo",due:inv.next_due};
 await c.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2",[owner,inv.student_id,JSON.stringify(m.student)]);
 if(m.sub)await c.query("UPDATE club_records SET payload=$3 WHERE owner=$1 AND id=$2",[owner,"sub:"+inv.student_id,JSON.stringify({...m.sub,due:inv.next_due,status:"Ativo"})]);
 await c.query("UPDATE pay_invoices SET status='paid',paid_on=$3,bank_reference=$4,paid_by=$5,closed_at=now(),closed_by=$5,version=version+1,pix_payload='' WHERE owner=$1 AND id=$2",[owner,id,paidOn,ref,actor]);
 await activateEnrollment(c,owner,inv.student_id);
 await auditPay(c,owner,id,actor,"settle",(source==="asaas"?"Asaas: ":"")+ref);
}
