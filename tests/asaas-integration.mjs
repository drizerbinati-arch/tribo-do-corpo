import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {PGlite} from "@electric-sql/pglite";
import ts from "typescript";
const root=fileURLToPath(new URL("../",import.meta.url)),require=createRequire(new URL("../package.json",import.meta.url));
const db=new PGlite(),schema=readFileSync(join(root,"db/schema.sql"),"utf8");await db.exec(schema);await db.exec(schema);
const query=async(s,p=[])=>{const result=await db.query(s,p);return {...result,rowCount:result.affectedRows||result.rows.length}};
const c={query,release(){}},pool={query,connect:async()=>c};
const dbSource=readFileSync(join(root,"db/portable.ts"),"utf8");
const trans=new Function(ts.transpile(dbSource.slice(dbSource.indexOf("export function translate"),dbSource.indexOf("type Param")).replace("export function","function"),{target:ts.ScriptTarget.ES2022})+";return translate;")();
const DB={prepare(s){return {bind(...params){const exec=()=>query(trans(s),params);return {all:async()=>({results:(await exec()).rows}),first:async()=>(await exec()).rows[0]||null,run:async()=>({meta:{changes:(await exec()).rowCount}})}}}}};
const map=new Map([[join(root,"db/portable.ts"),{database:()=>pool,initDb:async()=>{},DB}]]);
function load(f){
 let path=resolve(root,f);if(!existsSync(path))path+=".ts";if(map.has(path))return map.get(path);
 const js=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const ex={};map.set(path,ex);new Function("exports","require",js)(ex,n=>n.startsWith("@/")?load(n.slice(2)):n.startsWith(".")?load(resolve(dirname(path),n)):require(n));return ex
}
const auth=load("lib/portable-auth.ts"),gym=load("lib/gym.ts"),paylib=load("lib/tribo-pay.ts"),accesslib=load("lib/tribo-access.ts"),pay=load("app/api/pay/route.ts"),access=load("app/api/access/route.ts"),device=load("app/api/access/device/route.ts"),club=load("app/api/club/route.ts"),finance=load("app/api/finance/route.ts");
const origin="https://academy.invalid",password="Test-Password-12345",day=gym.today(),due=gym.shift(day,-10),next=paylib.nextBilling(due);
process.env.APP_URL=origin;
const sessions={};
for(const [id,role] of [["admin","admin"],["other","admin"],["staff","admin"],["teacher","teacher"],["student","student"],["s2user","student"],["otherstudent","student"]]){
 await query("INSERT INTO auth_users(id,email,password_hash,role) VALUES($1,$2,$3,$4)",[id,id+"@example.invalid",auth.hashPassword(password),role]);
 if(id==="staff"||id==="teacher")await query("INSERT INTO staff_accounts(user_id,owner,enabled,activated_at) VALUES($1,'admin',true,now())",[id]);
 sessions[id]=await auth.createSession({id});
}
const person=(id,name)=>({kind:"student",id,name,unit:"Principal",demo:false,membership:{plan:"Mensal",fee:150,status:"Ativo",due}});
for(const [owner,student,email] of [["admin",person("s1","Aluno A"),"student"],["admin",person("s2","Aluno B"),"s2user"],["other",person("s3","Outro"),"otherstudent"]]){
 await query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[owner,student.id,JSON.stringify(student)]);
 await query("INSERT INTO club_members(email,owner,student_id,enabled) VALUES($1,$2,$3,1)",[email+"@example.invalid",owner,student.id]);
}
let n=0;function check(v,msg){assert.ok(v,msg);console.log("PASS "+msg);n++}
async function call(route,body,role="admin",extra={}){
 const r=await route[body===undefined?"GET":"POST"](new Request(origin+"/api/test",{method:body===undefined?"GET":"POST",headers:{origin:extra.origin||origin,cookie:sessions[role]?"tribo_session="+sessions[role]:"","Content-Type":"application/json",...(extra.bearer?{authorization:"Bearer "+extra.bearer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {status:r.status,body:await r.json()};
}

const worker=load("lib/asaas-worker.ts"),webhook=load("app/api/pay/asaas/webhook/route.ts"),health=load("app/api/access/device/health/route.ts");
const key="mock_asaas_api_key_only_for_test",secret="mock-webhook-secret-0123456789-ABCDEF";
const issue={action:"issue",provider:"asaas",studentId:"s1",due,nextDue:next,amountCents:15000};
const rows=new Map(),byRef=new Map(),calls=[];
let loseResponse=false,rejectCreation=false,seq=0;
const oldFetch=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{
 const u=new URL(url);assert.ok(["api-sandbox.asaas.com","api.asaas.com"].includes(u.host));assert.equal(opts.headers.access_token,key);assert.equal(opts.redirect,"error");
 const path=u.pathname.slice(3),mode=u.host.includes("sandbox")?"sandbox":"production";calls.push([mode,opts.method,path]);
 if(path.startsWith("/customers/"))return Response.json({id:path.split("/").at(-1),name:"Pagador de teste",cpfCnpj:"DADO FICTICIO QUE NAO DEVE SER PERSISTIDO"});
 if(path==="/payments"&&opts.method==="GET"){
  const p=byRef.get(mode+":"+u.searchParams.get("externalReference"));return Response.json({data:p?[p]:[],hasMore:false});
 }
 if(path==="/payments"&&opts.method==="POST"){
  if(rejectCreation){rejectCreation=false;return Response.json({}, {status:400})}
  const b=JSON.parse(opts.body);assert.equal(b.billingType,"PIX");assert.equal(b.value,150);assert.equal(b.customer.startsWith("cus_"),true);
  const p={id:"pay_test"+(++seq),customer:b.customer,externalReference:b.externalReference,status:"PENDING",billingType:"PIX",dueDate:b.dueDate,value:b.value,netValue:148.01,deleted:false};
  rows.set(mode+":"+p.id,p);byRef.set(mode+":"+p.externalReference,p);
  if(loseResponse){loseResponse=false;throw Error("Timeout after commit in provider")}
  return Response.json(p);
 }
 const parts=path.split("/"),p=rows.get(mode+":"+parts[2]);
 if(!p)return Response.json({}, {status:404});
 if(parts[3]==="pixQrCode")return Response.json({payload:paylib.pixPayload({pixKey:"123e4567-e12b-12d1-a456-426655440000",merchant:"TRIBO CORPO",city:"MOCOCA"},15000,"TESTE123"),expirationDate:new Date(Date.now()+3600000).toISOString()});
 return Response.json(p);
};
Object.assign(process.env,{ASAAS_MODE:"sandbox",ASAAS_OWNER_ID:"admin",ASAAS_API_KEY:key,ASAAS_WEBHOOK_TOKEN:secret,ASAAS_PRODUCTION_ENABLED:"false"});
const link=async(studentId="s1",customer="cus_test1",role="admin")=>call(pay,{action:"linkCustomer",studentId,customerId:customer,currentPassword:password,confirmed:true},role);
const latest=async(studentId="s1")=>(await call(pay,undefined)).body.invoices.find(i=>i.studentId===studentId&&i.status==="open");
const event=async(p,id,type="PAYMENT_RECEIVED",token=secret)=>{const r=await webhook.POST(new Request(origin+"/api/pay/asaas/webhook",{method:"POST",headers:{"asaas-access-token":token,"content-type":"application/json"},body:JSON.stringify({id,event:type,payment:{id:p.id,externalReference:p.externalReference,status:"RECEIVED",value:0.01}})}));return r.status};
const payment=async(i,mode)=>rows.get(mode+":"+i.remoteId);
async function sync(i){return call(pay,{action:"syncGateway",id:i.id})}
try{
 check((await call(pay,issue)).status===409,"Vínculo obrigatório");
 check((await link("s1","cus_test1","staff")).status===403,"Admin adicional não vincula");
 check((await link()).status===200,"Cliente vinculado sem armazenar CPF");
 check((await link("s2","cus_test1")).status===409,"Mesmo cliente não pode vincular dois alunos");
 check((await call(pay,issue)).status===200,"Reserva sandbox criada");
 check((await call(pay,issue)).status===409,"Reserva impede duplicidade");
 check((await call(pay,undefined,"student")).body.invoices.length===0,"Sandbox não aparece no portal real");
 await worker.asaasTick();
 let inv=await latest(),p=await payment(inv,"sandbox");
 check(inv.gatewayState==="ready"&&!!p&&!!inv.pixPayload,"Pix sandbox criado");
 check((await event(p,"evt_forged","PAYMENT_RECEIVED","wrong"))===401,"Webhook sem token rejeitado");
 p.status="RECEIVED";p.paymentDate=day;
 check(await event(p,"evt_sandbox")===200,"Webhook sandbox persistido");
 await worker.asaasTick();
 let history=(await call(pay,undefined)).body.invoices.find(i=>i.id===inv.id);
 check(history.gatewayState==="sandbox_received"&&history.status==="cancelled","Simulação encerrada sem baixa real");
 check((await query("SELECT count(*)::int n FROM club_records WHERE owner='admin'")).rows[0].n===0,"Sandbox não registra recebimento");
 process.env.ASAAS_MODE="production";
 check((await call(pay,issue)).status===409,"Produção exige habilitação explícita");
 process.env.ASAAS_PRODUCTION_ENABLED="true";
 check((await link()).status===200,"Vínculo separado em produção");
 check((await call(pay,issue)).status===200,"Reserva produção simulada");
 loseResponse=true;await worker.asaasTick();
 inv=await latest();check(inv.gatewayState==="unknown"&&!inv.pixPayload,"Resposta de criação perdida mantém reserva");
 const postCount=calls.filter(c=>c[1]==="POST"&&c[0]==="production").length;
 check((await sync(inv)).status===200,"Reconsulta agendada");
 await worker.asaasTick();
 inv=await latest();p=await payment(inv,"production");
 check(inv.gatewayState==="ready"&&!!p&&!!inv.pixPayload,"Recupera cobrança pela referência externa");
 check(calls.filter(c=>c[1]==="POST"&&c[0]==="production").length===postCount,"Jamais repete criação incerta");
 check((await call(pay,undefined,"other")).body.invoices.length===0,"Outra academia isolada");
 check((await call(pay,undefined,"student")).body.invoices[0].pixPayload===inv.pixPayload,"Aluno vê seu Pix dinâmico");
 check((await call(pay,{action:"settle",id:inv.id,version:inv.version,paidOn:day,amountCents:15000,bankReference:"E12345678"+"1".repeat(23),confirmed:true})).status===409,"Gateway não aceita baixa manual");
 check((await call(pay,{action:"cancel",id:inv.id,version:inv.version,reason:"Cancelamento manual"})).status===409,"Gateway não aceita cancelamento local");
 p.status="CONFIRMED";p.paymentDate=day;
 check(await event(p,"evt_confirm")===200,"Evento confirmado recebido");
 await worker.asaasTick();inv=await latest();check(inv.gatewayState==="confirmed"&&!inv.pixPayload,"Aguarda disponibilidade de saldo");
 check((await query("SELECT count(*)::int n FROM club_records WHERE owner='admin'")).rows[0].n===0,"Confirmação incompleta não renova");
 p.status="RECEIVED";p.value=149;
 await event(p,"evt_wrong_amount");await worker.asaasTick();inv=await latest();
 check(inv.gatewayState==="review"&&!inv.pixPayload,"Divergência de valor bloqueada");
 p.value=150;
 await event(p,"evt_paid");await worker.asaasTick();history=(await call(pay,undefined)).body.invoices.find(i=>i.id===inv.id);
 check(history.status==="paid"&&history.gatewayState==="received","Recebimento verificado concilia automaticamente");
 check(JSON.parse((await query("SELECT payload FROM gym_entries WHERE owner='admin' AND id='s1'")).rows[0].payload).membership.due===next,"Mensalidade renovada");
 check(await event(p,"evt_paid")===200,"Reentrega idempotente aceita");
 await event(p,"evt_paid_2");await worker.asaasTick();
 check((await query("SELECT count(*)::int n FROM club_records WHERE owner='admin' AND payload::jsonb->>'kind'='payment'")).rows[0].n===1,"Eventos repetidos não duplicam receita");
 p.status="REFUNDED";await event(p,"evt_refund","PAYMENT_REFUNDED");await worker.asaasTick();
 history=(await call(pay,undefined)).body.invoices.find(i=>i.id===inv.id);
 check(history.gatewayState==="review"&&history.status==="paid","Estorno exige revisão, não reversão financeira silenciosa");
 check((await link("s2","cus_test2")).status===200,"Segundo cliente legítimo vinculado");
 const second={...issue,studentId:"s2"};
 check((await call(pay,second)).status===200,"Segunda reserva");
 rejectCreation=true;await worker.asaasTick();
 check(!await latest("s2"),"Rejeição definitiva mais busca vazia encerra reserva");
 check((await call(pay,second)).status===200,"Emissão corrigida após rejeição");
 await worker.asaasTick();
 let otherInv=await latest("s2"),otherP=await payment(otherInv,"production");otherP.deleted=true;
 await event(otherP,"evt_deleted","PAYMENT_DELETED");await worker.asaasTick();
 check(!await latest("s2"),"Cancelamento confirmado no provedor encerra reserva");
 check((await call(pay,second)).status===200,"Nova cobrança após cancelamento remoto");
 await worker.asaasTick();otherInv=await latest("s2");otherP=await payment(otherInv,"production");
 await query("UPDATE gym_entries SET payload=jsonb_set(payload::jsonb,'{membership,fee}','160')::text WHERE owner='admin' AND id='s2'");
 otherP.status="RECEIVED";otherP.paymentDate=day;await event(otherP,"evt_plan_changed");await worker.asaasTick();
 check((await latest("s2")).gatewayState==="review","Crédito de plano alterado não renova automaticamente");
 check((await query("SELECT count(*)::int n FROM club_records WHERE owner='admin' AND payload::jsonb->>'kind'='payment'")).rows[0].n===1,"Não há baixa parcial em conflito de plano");
 // Device heartbeat authenticates without granting access.
 const d=await call(access,{action:"deviceCreate",label:"Leitor teste",direction:"entry",currentPassword:password});
 check(d.status===200&&!!d.body.token,"Leitor criado");
 async function ping(t){const r=await health.POST(new Request(origin+"/api/access/device/health",{method:"POST",headers:{authorization:"Bearer "+t}}));return {status:r.status,data:await r.json()}}
 check((await ping("wrong")).status===401,"Heartbeat sem credencial recusado");
 const pinged=await ping(d.body.token);check(pinged.status===200&&pinged.data.ok&&!Object.hasOwn(pinged.data,"allowed"),"Heartbeat sem decisão de abertura");
 check((await ping(d.body.token)).status===429,"Heartbeat limitado");
 check((await query("SELECT count(*)::int n FROM access_visits")).rows[0].n===0,"Heartbeat não cria visita");
 const readers=(await call(access,undefined)).body.devices;check(!!readers[0].lastHeartbeatAt,"Sinal do leitor aparece no painel");
 await call(access,{action:"deviceRevoke",id:readers[0].id});
 check((await ping(d.body.token)).status===401,"Leitor revogado não autentica");
 console.log(n+" verificações Asaas e leitor aprovadas.");
}finally{globalThis.fetch=oldFetch;await db.close()}
