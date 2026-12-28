import {randomUUID,randomBytes} from "node:crypto";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,verifyPassword,attemptDelay} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent,membership} from "@/lib/academy-account";
import {payAction,pixPayload,pixText,nextBilling,type PaySettings,type PayStudent,type Invoice} from "@/lib/tribo-pay";
import {today,type Student} from "@/lib/gym";
import type {Subscription,Offer} from "@/lib/club";
import {asaas,asaasConfig,customerId} from "@/lib/asaas-config";
import {PayFault as Fault,auditPay as audit,settlePay,type PayRow} from "@/lib/pay-settlement";
export const runtime="nodejs";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const columns=`i.id::text,i.student_id AS "studentId",COALESCE(e.payload::jsonb->>'name','Aluno') AS "studentName",i.due::text,i.next_due::text AS "nextDue",i.amount_cents AS "amountCents",i.txid,CASE WHEN i.status='open' AND (g.invoice_id IS NULL OR (g.state='ready' AND g.qr_expires_at>now())) THEN i.pix_payload ELSE '' END AS "pixPayload",i.merchant,i.status,i.version,i.created_at AS "createdAt",i.paid_on::text AS "paidOn",i.closed_at AS "closedAt",i.cancel_reason AS "cancelReason",g.mode AS "gatewayMode",g.state AS "gatewayState",g.qr_expires_at AS "qrExpiresAt"`;
const settingsQuery='SELECT pix_key AS "pixKey",merchant,city,version FROM pay_settings WHERE owner=$1';
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Entre para continuar."},401);
 if(u.role==="teacher")return json({error:"Acesso restrito."},403);
 try{
  const db=database(),gateway=asaasConfig(),enabled=gateway?.owner===u.owner?gateway:null,sid=u.role==="student"?await memberStudent(db,u):null;
  if(u.role==="student"&&!sid)return json({error:"Aluno não encontrado."},404);
  const invoices=(await db.query<Invoice>(`SELECT ${columns}${u.role==="admin"?',i.bank_reference AS "bankReference",g.remote_id AS "remoteId",g.message AS "gatewayMessage",g.external_ref AS "externalReference",g.net_cents AS "netCents"':''} FROM pay_invoices i JOIN gym_entries e ON e.owner=i.owner AND e.id=i.student_id LEFT JOIN pay_asaas_jobs g ON g.owner=i.owner AND g.invoice_id=i.id WHERE i.owner=$1 AND ($2::text IS NULL OR (i.student_id=$2 AND g.mode IS DISTINCT FROM 'sandbox')) ORDER BY i.created_at DESC,i.id LIMIT 2000`,[u.owner,sid])).rows;
  for(const invoice of invoices){if(invoice.gatewayMode&&invoice.gatewayMode!==enabled?.mode){invoice.pixPayload="";if(u.role==="admin")invoice.gatewayMessage="Ambiente da cobrança não está ativo. Restaure a configuração correspondente para sincronizar."}}
  if(u.role==="student"){const m=await membership(db,u.owner,sid!);return json({invoices:invoices.map(i=>i.status==="open"&&(!m?.m||!m.consistent||m.m.status==="Pausado"||m.m.due!==i.due||Math.round(m.m.fee*100)!==i.amountCents||nextBilling(i.due,m.period)!==i.nextDue)?{...i,pixPayload:""}:i),day:today()})}
  const cfg=(await db.query<PaySettings>(settingsQuery,[u.owner])).rows[0]||null;
  const [students,records]=await Promise.all([db.query<{payload:string}>("SELECT payload FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false' ORDER BY payload::jsonb->>'name'",[u.owner]),db.query<{payload:string}>("SELECT payload FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind' IN ('subscription','offer')",[u.owner])]);
  const all=records.rows.map(r=>JSON.parse(r.payload) as Subscription|Offer),subs=new Map(all.filter((r):r is Subscription=>r.kind==="subscription"&&r.id==="sub:"+r.studentId).map(r=>[r.studentId,r])),offers=new Map(all.filter((r):r is Offer=>r.kind==="offer").map(r=>[r.id,r]));
  const links=new Map(enabled?(await db.query<{student_id:string;customer_id:string;customer_name:string}>("SELECT student_id,customer_id,customer_name FROM pay_asaas_customers WHERE owner=$1 AND mode=$2",[u.owner,enabled.mode])).rows.map(r=>[r.student_id,r]):[]);
  const people:PayStudent[]=students.rows.flatMap(r=>{const st=JSON.parse(r.payload) as Student,m=st.membership;if(!m?.due||!m.fee)return [];const sub=subs.get(st.id),consistent=!sub||(m.due===sub.due&&m.status===sub.status&&Math.round(m.fee*100)===Math.round(sub.price*100));return [{id:st.id,name:st.name,plan:m.plan,due:m.due,nextDue:nextBilling(m.due,sub?offers.get(sub.offerId)?.period:undefined),amountCents:Math.round(m.fee*100),status:m.status,asaasCustomer:links.get(st.id)?.customer_id,asaasName:links.get(st.id)?.customer_name,ready:consistent&&m.status!=="Pausado"&&m.fee>0}]});
  return json({invoices:invoices.map(i=>i.status==="open"&&!people.some(s=>s.id===i.studentId&&s.ready&&s.due===i.due&&s.nextDue===i.nextDue&&s.amountCents===i.amountCents)?{...i,pixPayload:""}:i),students:people,day:today(),configured:!!cfg||!!enabled,manualConfigured:!!cfg,gateway:enabled?{mode:enabled.mode}:null,settings:u.isOwner?cfg:null,canConfigure:u.isOwner});
 }catch{return json({error:"Não foi possível consultar as cobranças."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(u?.role!=="admin")return json({error:"Acesso restrito à administração."},403);
 let body:unknown;try{body=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const parsed=payAction.safeParse(body);if(!parsed.success)return json({error:"Revise os campos. Para confirmar Pix, use o ID End-to-End de 32 caracteres do extrato bancário."},400);
 const v=parsed.data,owner=u.owner,gateway=asaasConfig(),enabled=gateway?.owner===owner?gateway:null;
 if(v.action==="linkCustomer"){
  if(!u.isOwner||!enabled)return json({error:"Somente o administrador principal pode vincular clientes com a integração ativa."},403);
  if(await attemptDelay("asaas-link:"+u.id))return json({error:"Aguarde antes de tentar novamente."},429);
  const a=(await database().query<{password_hash:string}>("SELECT password_hash FROM auth_users WHERE id=$1",[u.id])).rows[0];
  if(!a||!verifyPassword(v.currentPassword,a.password_hash))return json({error:"Senha atual incorreta."},400);
  try{
   const customer=await asaas<{id:string;name:string;deleted?:boolean}>(enabled,"/customers/"+v.customerId);
   if(customer.id!==v.customerId||!customerId.test(customer.id)||customer.deleted||typeof customer.name!=="string"||!customer.name.trim())throw new Fault("Cliente não localizado na conta Asaas.");
   const conn=await database().connect();try{await conn.query("BEGIN");await lockAcademy(conn,owner);
    if(!await activeSession(conn,req,u))throw new Fault("Sessão expirada.",401);
    const m=await membership(conn,owner,v.studentId,true);if(!m)throw new Fault("Aluno não encontrado.",404);
    if((await conn.query("SELECT 1 FROM pay_asaas_jobs g JOIN pay_invoices i ON i.owner=g.owner AND i.id=g.invoice_id WHERE g.owner=$1 AND g.mode=$2 AND i.student_id=$3 AND i.status='open' LIMIT 1",[owner,enabled.mode,v.studentId])).rowCount)throw new Fault("Existe uma cobrança Asaas em aberto para este aluno.");
    await conn.query("INSERT INTO pay_asaas_customers(owner,student_id,mode,customer_id,customer_name,linked_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(owner,student_id,mode) DO UPDATE SET customer_id=excluded.customer_id,customer_name=excluded.customer_name,linked_by=excluded.linked_by,linked_at=now()",[owner,v.studentId,enabled.mode,customer.id,customer.name.slice(0,150),u.id]);
    await conn.query("DELETE FROM auth_attempts WHERE subject=$1",["asaas-link:"+u.id]);await conn.query("COMMIT");return json({ok:true});
   }catch(e){await conn.query("ROLLBACK");throw e}finally{conn.release()}
  }catch(e){return json({error:e instanceof Fault?e.message:"Não foi possível vincular. Confira a conta, o cliente e se o ID já está vinculado."},e instanceof Fault?e.status:409)}
 }
 if(v.action==="settings"){
  if(!u.isOwner)return json({error:"Somente o administrador principal configura o recebedor."},403);
  const delay=await attemptDelay("pay-settings:"+u.id);if(delay)return json({error:"Aguarde alguns minutos antes de tentar novamente."},429);
 }
 const c=await database().connect();
 try{
  await c.query("BEGIN");await lockAcademy(c,owner);
  if(!await activeSession(c,req,u))throw new Fault("Sessão expirada.",401);
  if(v.action==="settings"){
   if(!u.isOwner)throw new Fault("Somente o administrador principal pode configurar o recebedor.",403);
   const account=(await c.query<{password_hash:string}>("SELECT password_hash FROM auth_users WHERE id=$1",[u.id])).rows[0];
   if(!account||!verifyPassword(v.currentPassword,account.password_hash))throw new Fault("Senha atual incorreta.",400);
   await c.query("DELETE FROM auth_attempts WHERE subject=$1",["pay-settings:"+u.id]);
   const merchant=pixText(v.merchant),city=pixText(v.city);
   const key=v.pixKey.toLowerCase();
   try{pixPayload({pixKey:key,merchant,city},100,"VALIDACAO")}catch{throw new Fault("Use uma chave Pix válida, nome de até 25 e cidade de até 15 caracteres.",400)}
   const old=(await c.query<PaySettings>(settingsQuery,[owner])).rows[0];
   if((old?.version||0)!==v.version)throw new Fault("Configuração alterada. Atualize a tela.");
   if(old&&(old.pixKey!==key||old.merchant!==merchant||old.city!==city)&&(await c.query("SELECT 1 FROM pay_invoices WHERE owner=$1 AND status='open' LIMIT 1",[owner])).rowCount)throw new Fault("Cancele ou concilie as cobranças abertas antes de trocar o recebedor.");
   await c.query("INSERT INTO pay_settings(owner,pix_key,merchant,city,updated_by) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner) DO UPDATE SET pix_key=excluded.pix_key,merchant=excluded.merchant,city=excluded.city,updated_by=excluded.updated_by,updated_at=now(),version=pay_settings.version+1",[owner,key,merchant,city,u.id]);
  }else if(v.action==="syncGateway"){
   if(!enabled)throw new Fault("Integração Asaas não configurada.");
   if(!(await c.query("UPDATE pay_asaas_jobs SET next_run=now(),request_version=request_version+1 WHERE owner=$1 AND invoice_id=$2 AND mode=$3",[owner,v.id,enabled.mode])).rowCount)throw new Fault("Cobrança Asaas não encontrada.",404);
  }else if(v.action==="issue"){
   const cfg=(await c.query<PaySettings>(settingsQuery,[owner])).rows[0];if(v.provider==="manual"&&!cfg)throw new Fault("Configure o Pix da academia primeiro.");
   if(v.provider==="asaas"&&!enabled)throw new Fault("Integração Asaas não configurada.");
   const m=await membership(c,owner,v.studentId,true);
   if(!m?.m||!m.consistent||m.m.status==="Pausado"||m.m.due!==v.due||Math.round(m.m.fee*100)!==v.amountCents||v.nextDue!==nextBilling(v.due,m.period))throw new Fault("Plano, valor ou período mudou. Atualize antes de emitir.");
   if((await c.query("SELECT 1 FROM club_records WHERE owner=$1 AND id=$2",[owner,"payment:renew:"+v.studentId+":"+v.due])).rowCount)throw new Fault("Este vencimento já foi renovado.");
   const id=randomUUID(),txid="TR"+randomBytes(11).toString("hex").toUpperCase();
   const link=v.provider==="asaas"?(await c.query<{customer_id:string}>("SELECT customer_id FROM pay_asaas_customers WHERE owner=$1 AND student_id=$2 AND mode=$3",[owner,v.studentId,enabled!.mode])).rows[0]:null;
   if(v.provider==="asaas"&&!link)throw new Fault("Vincule o cliente Asaas ao aluno antes de emitir.");
   const inserted=await c.query("INSERT INTO pay_invoices(owner,id,student_id,due,next_due,amount_cents,txid,pix_payload,merchant,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING",[owner,id,v.studentId,v.due,v.nextDue,v.amountCents,txid,v.provider==="asaas"?"":pixPayload(cfg!,v.amountCents,txid),v.provider==="asaas"?"Pix via Asaas":cfg!.merchant,u.id]);
   if(!inserted.rowCount)throw new Fault("Já existe uma cobrança para este vencimento.");
   if(link&&enabled)await c.query("INSERT INTO pay_asaas_jobs(owner,invoice_id,mode,customer_id,external_ref,remote_due) VALUES($1,$2,$3,$4,$5,$6)",[owner,id,enabled.mode,link.customer_id,"tribo-"+id,v.due<today()?today():v.due]);
   await audit(c,owner,id,u.id,"issue",v.provider==="asaas"?"Asaas "+enabled!.mode:"");
  }else{
   const inv=(await c.query<PayRow>("SELECT student_id,due::text,next_due::text,amount_cents,status,version,txid FROM pay_invoices WHERE owner=$1 AND id=$2 FOR UPDATE",[owner,v.id])).rows[0];
   if(!inv||inv.status!=="open"||inv.version!==v.version)throw new Fault("Cobrança já finalizada ou alterada; atualize a tela.");
   if((await c.query("SELECT 1 FROM pay_asaas_jobs WHERE owner=$1 AND invoice_id=$2",[owner,v.id])).rowCount)throw new Fault("Cobrança Asaas: sincronize com o provedor. Não faça baixa ou cancelamento manual.");
   if(v.action==="cancel"){
    await c.query("UPDATE pay_invoices SET status='cancelled',closed_at=now(),closed_by=$3,cancel_reason=$4,version=version+1 WHERE owner=$1 AND id=$2",[owner,v.id,u.id,v.reason]);
    await audit(c,owner,v.id,u.id,"cancel",v.reason);
   }else{
    if(v.paidOn>today()||v.amountCents!==inv.amount_cents)throw new Fault("O valor recebido precisa ser igual ao valor da cobrança e a data não pode ser futura.",400);
    await settlePay(c,owner,v.id,inv,u.id,v.paidOn,v.amountCents,v.bankReference.toUpperCase(),"manual");
   }
  }
  await c.query("COMMIT");return json({ok:true});
 }catch(e){await c.query("ROLLBACK");if(e instanceof Fault)return json({error:e.message},e.status);if((e as {code?:string}).code==="23505")return json({error:"Registro duplicado."},409);return json({error:"Não foi possível salvar a cobrança."},500)}finally{c.release()}
}
