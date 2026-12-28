import {randomUUID} from "node:crypto";
import {database,initDb} from "@/db/portable";
import {lockAcademy,membership} from "./academy-account";
import {asaas,asaasConfig,paymentId,ProviderError,type AsaasConfig,type ProviderPayment} from "./asaas-config";
import {auditPay,PayFault,settlePay,type PayRow} from "./pay-settlement";
import {nextBilling,pixCRC16} from "./tribo-pay";
import {today} from "./gym";
import type {PoolClient} from "pg";

type Job={owner:string;invoice_id:string;mode:string;customer_id:string;external_ref:string;remote_id:string|null;remote_due:string;state:string;attempted:boolean;request_version:number;lease_id:string;amount_cents:number;student_id:string;due:string;next_due:string;status:string};
type Outcome={state:string;message:string;remote?:ProviderPayment;payload?:string;expires?:string;retry?:boolean;resetAttempt?:boolean};
const date=(s:unknown):s is string=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?Math.round(v*100):null;
const matching=(p:ProviderPayment,j:Job)=>paymentId.test(p.id)&&(!j.remote_id||j.remote_id===p.id)&&p.externalReference===j.external_ref&&p.customer===j.customer_id&&p.billingType==="PIX";
async function lookup(cfg:AsaasConfig,j:Job){
 if(j.remote_id)return asaas<ProviderPayment>(cfg,"/payments/"+j.remote_id);
 const r=await asaas<{data?:ProviderPayment[];hasMore?:boolean}>(cfg,"/payments?externalReference="+encodeURIComponent(j.external_ref)+"&limit=2");
 if(!Array.isArray(r.data)||r.hasMore||r.data.length>1)throw new PayFault("Mais de uma cobrança ou retorno inconsistente no Asaas. Revise.");
 return r.data[0]||null;
}
async function assess(cfg:AsaasConfig,j:Job,first:boolean):Promise<Outcome>{
 let p:ProviderPayment|null=null,sent=false;
 try{
  p=await lookup(cfg,j);
  if(!p&&first){
   const m=await membership(database(),j.owner,j.student_id);
   if(!m?.m||!m.consistent||m.m.status==="Pausado"||m.m.due!==j.due||Math.round(m.m.fee*100)!==j.amount_cents||nextBilling(j.due,m.period)!==j.next_due||j.status!=="open")return {state:"cancelled",message:"Reserva encerrada: plano alterado antes da emissão. Não foi enviada nova cobrança."};
   sent=true;p=await asaas<ProviderPayment>(cfg,"/payments",{customer:j.customer_id,billingType:"PIX",value:j.amount_cents/100,dueDate:j.remote_due,description:"Mensalidade Tribo do Corpo",externalReference:j.external_ref,postalService:false});
  }
  if(!p)return {state:"unknown",message:"Emissão não localizada. Não será reenviada automaticamente; confira a referência no Asaas e sincronize.",retry:false};
  if(!matching(p,j))return {state:"review",message:"Identificadores ou meio de pagamento divergentes. Revise no Asaas."};
  if(p.deleted===true)return {state:"cancelled",message:"Remoção confirmada pelo Asaas.",remote:p};
  if(p.dueDate!==j.remote_due||cents(p.value)!==j.amount_cents)return {state:"review",message:"Valor ou vencimento divergente no Asaas. A baixa automática foi bloqueada.",remote:p};
  if((Array.isArray(p.refunds)&&p.refunds.length)||/REFUND|CHARGEBACK/.test(p.status))return {state:"review",message:"Estorno ou contestação. Faça a revisão financeira no Asaas; não houve reversão automática.",remote:p};
  if(p.status==="RECEIVED"){
   if(!date(p.paymentDate)||p.paymentDate>today())return {state:"review",message:"Recebimento sem data válida. Revise no Asaas.",remote:p};
   return {state:cfg.mode==="sandbox"?"sandbox_received":"received",message:cfg.mode==="sandbox"?"Pagamento de teste confirmado; sem renovação real.":"Recebimento confirmado na API do Asaas.",remote:p};
  }
  if(p.status==="CONFIRMED")return {state:"confirmed",message:"Pagamento informado; aguardando saldo disponível no Asaas.",remote:p};
  if(p.status!=="PENDING"&&p.status!=="OVERDUE")return {state:"review",message:"Situação do Asaas requer conferência.",remote:p};
  if(j.status!=="open")return {state:"review",message:"Cobrança local encerrada, mas ativa no Asaas. Não restaure cobranças encerradas.",remote:p};
  const qr=await asaas<{payload?:string;expirationDate?:string}>(cfg,"/payments/"+p.id+"/pixQrCode");
  // Asaas returns local wall time in some responses. Interpret explicitly as São Paulo.
  const exp=String(qr.expirationDate||"").replace(" ","T");
  const expiry=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(exp)?exp+"-03:00":exp;
  if(typeof qr.payload!=="string"||qr.payload.length<40||qr.payload.length>2048||!qr.payload.startsWith("000201")||!qr.payload.endsWith(pixCRC16(qr.payload.slice(0,-4)))||!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=Date.now())return {state:"review",message:"QR expirado ou inválido. Confira a configuração Pix no Asaas e sincronize.",remote:p};
  return {state:"ready",message:"Pix dinâmico disponível.",remote:p,payload:qr.payload,expires:new Date(expiry).toISOString()};
 }catch(e){
  // Explicit rejected creation plus an empty authoritative reference lookup may be closed safely.
  if(first&&sent&&e instanceof ProviderError&&[400,422].includes(e.code)){
   try{if(!await lookup(cfg,j))return {state:"cancelled",message:"Emissão rejeitada pelo Asaas, sem cobrança localizada. Corrija o cadastro e emita novamente."}}catch{/* retain the reservation */}
  }
  if(first&&!sent&&!p&&!(e instanceof PayFault))return {state:"queued",message:"Consulta inicial indisponível. Nenhuma criação foi enviada; nova tentativa agendada.",retry:true,resetAttempt:true};
  if(e instanceof PayFault)return {state:"review",message:e.message,remote:p&&matching(p,j)?p:undefined};
  return {state:"unknown",message:"Consulta ou emissão não confirmada. A integração não repetirá a criação; sincronize após conferir.",remote:p&&matching(p,j)?p:undefined,retry:!!(p&&matching(p,j))||!!j.remote_id};
 }
}
async function apply(c:PoolClient,cfg:AsaasConfig,j:Job,o:Outcome){
 await lockAcademy(c,j.owner);
 const current=(await c.query<{lease_id:string;request_version:number;state:string}>( "SELECT lease_id::text,request_version,state FROM pay_asaas_jobs WHERE owner=$1 AND invoice_id=$2 FOR UPDATE",[j.owner,j.invoice_id])).rows[0];
 if(!current||current.lease_id!==j.lease_id)return;
 const inv=(await c.query<PayRow>("SELECT student_id,due::text,next_due::text,amount_cents,status,version,txid FROM pay_invoices WHERE owner=$1 AND id=$2 FOR UPDATE",[j.owner,j.invoice_id])).rows[0];
 if(!inv)throw Error("Missing invoice");
 let state=o.state,message=o.message;
 const remote=o.remote;
 // Authenticated refund notifications require review even if the provider's state is temporarily stale.
 const risk=remote&&(await c.query("SELECT 1 FROM pay_asaas_webhooks WHERE owner=$1 AND mode=$2 AND remote_id=$3 AND (event_type LIKE 'PAYMENT_REFUND%' OR event_type LIKE 'PAYMENT_CHARGEBACK%' OR event_type='PAYMENT_PARTIALLY_REFUNDED' OR event_type='PAYMENT_RECEIVED_IN_CASH_UNDONE') LIMIT 1",[j.owner,cfg.mode,remote.id])).rowCount;
 if(risk){state="review";message="Notificação de estorno ou contestação. Confira no Asaas e ajuste o financeiro manualmente."}
 if(state==="received"&&remote&&inv.status==="open"){
  // Savepoint ensures a business conflict cannot partially credit the academy.
  await c.query("SAVEPOINT asaas_settle");
  try{await settlePay(c,j.owner,j.invoice_id,inv,j.owner,remote.paymentDate!,j.amount_cents,"ASAAS:"+remote.id,"asaas");await c.query("RELEASE SAVEPOINT asaas_settle")}
  catch(e){await c.query("ROLLBACK TO SAVEPOINT asaas_settle");await c.query("RELEASE SAVEPOINT asaas_settle");if(e instanceof PayFault||(e as {code?:string}).code==="23505"){state="review";message="Crédito no Asaas sem baixa local: plano ou recebimento conflitante. Revise com o financeiro."}else throw e}
 }else if(state==="received"&&inv.status!=="paid"){state="review";message="Pagamento recebido de cobrança encerrada. Revise manualmente."}
 if((state==="sandbox_received"||state==="cancelled")&&inv.status==="open"){
  await c.query("UPDATE pay_invoices SET status='cancelled',pix_payload='',closed_at=now(),closed_by=$3,cancel_reason=$4,version=version+1 WHERE owner=$1 AND id=$2",[j.owner,j.invoice_id,j.owner,message]);
  await auditPay(c,j.owner,j.invoice_id,j.owner,"cancel",message);
 }else if(state==="cancelled"&&inv.status==="paid"){state="review";message="Cobrança já recebida e removida no Asaas. Revise o financeiro."}
 if(state==="ready"&&inv.status!=="open"){state="review";message="Cobrança encerrada localmente e reativada no Asaas."}
 if(inv.status==="paid"&&state!=="received"){state="review";message="Recebimento local já registrado, mas situação no Asaas requer revisão."}
 await c.query("UPDATE pay_invoices SET pix_payload=$3 WHERE owner=$1 AND id=$2 AND status='open'",[j.owner,j.invoice_id,state==="ready"?o.payload||"":""]);
 await c.query(`UPDATE pay_asaas_jobs SET remote_id=COALESCE($3,remote_id),state=$4,message=$5,remote_status=COALESCE($6,remote_status),qr_expires_at=$7,net_cents=COALESCE($8,net_cents),
  attempted=CASE WHEN $11 THEN false ELSE attempted END,lease_id=NULL,lease_until=NULL,updated_at=now(),next_run=CASE WHEN request_version<>$9 THEN now() WHEN $10 THEN now()+interval '5 minutes' ELSE NULL END
  WHERE owner=$1 AND invoice_id=$2`,[j.owner,j.invoice_id,remote?.id||null,state,message,remote?.status||null,state==="ready"?o.expires||null:null,remote&&cents(remote.netValue)!==null?cents(remote.netValue):null,j.request_version,!!o.retry,!!o.resetAttempt]);
}
let running=false,started=false;
export async function asaasTick(){
 const cfg=asaasConfig();if(!cfg||running)return;running=true;
 try{
  await initDb();
  const db=database();
  // Claim jobs via a DB lease; mark attempted BEFORE any remote POST. Never blindly repeat an uncertain creation.
  for(let k=0;k<10;k++){
   const lease=randomUUID(),c=await db.connect();
   let j:Job|undefined,first=false;
   try{
    await c.query("BEGIN");
    const row=(await c.query<Job>(`SELECT g.owner,g.invoice_id::text,g.mode,g.customer_id,g.external_ref,g.remote_id,g.remote_due::text,g.state,g.attempted,g.request_version,i.amount_cents,i.student_id,i.due::text,i.next_due::text,i.status
      FROM pay_asaas_jobs g JOIN pay_invoices i ON i.owner=g.owner AND i.id=g.invoice_id
      WHERE g.owner=$1 AND g.mode=$2 AND (g.lease_until IS NULL OR g.lease_until<now()) AND (g.next_run<=now() OR g.lease_until<now())
      ORDER BY g.next_run NULLS FIRST,g.invoice_id LIMIT 1 FOR UPDATE OF g SKIP LOCKED`,[cfg.owner,cfg.mode])).rows[0];
    if(row){first=!row.attempted;j={...row,lease_id:lease};await c.query("UPDATE pay_asaas_jobs SET attempted=true,lease_id=$3,lease_until=now()+interval '90 seconds',next_run=NULL,state=CASE WHEN attempted THEN state ELSE 'creating' END WHERE owner=$1 AND invoice_id=$2",[j.owner,j.invoice_id,lease])}
    await c.query("COMMIT");
   }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
   if(!j)break;
   const outcome=await assess(cfg,j,first),conn=await db.connect();
   try{await conn.query("BEGIN");await apply(conn,cfg,j,outcome);await conn.query("COMMIT")}catch{await conn.query("ROLLBACK");console.warn("[Tribo Pay] Processamento pendente; nova consulta após a expiração da reserva.")}finally{conn.release()}
  }
 }catch{console.warn("[Tribo Pay] Serviço Asaas temporariamente indisponível.")}
 finally{running=false}
}
export function startAsaasWorker(){
 if(started||!process.env.DATABASE_URL||process.env.NEXT_PHASE==="phase-production-build")return;started=true;
 const tick=()=>void asaasTick();setTimeout(tick,10000).unref();setInterval(tick,10000).unref();
}
