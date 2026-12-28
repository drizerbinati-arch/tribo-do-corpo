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
const cfg={action:"settings",pixKey:"123e4567-e12b-12d1-a456-426655440000",merchant:"TRIBO DO CORPO",city:"MOCOCA",version:0,currentPassword:password};
const issue={action:"issue",studentId:"s1",due,nextDue:next,amountCents:15000};
const ref="E12345678"+"12345678901234567890123";
try{
 check(paylib.pixCRC16("123456789")==="29B1","CRC16 CCITT conhecido");
 check(paylib.nextBilling("2026-01-31")==="2026-02-28"&&paylib.nextBilling("2026-01-31","Trimestral")==="2026-04-30","Datas de vencimento no fim do mês");
 check((await call(pay,cfg,"teacher")).status===403,"Professor não altera recebedor");
 check((await call(pay,cfg,"staff")).status===403,"Admin adicional não altera recebedor");
 check((await call(pay,{...cfg,currentPassword:"errada"})).status===400,"Configuração exige senha");
 check((await call(pay,cfg)).status===200,"Pix configurado pelo proprietário");
 check((await call(pay,issue,"student")).status===403,"Aluno não emite cobrança");
 check((await call(pay,{...issue,amountCents:1})).status===409,"Valor adulterado rejeitado");
 check((await call(pay,{...issue,nextDue:gym.shift(next,1)})).status===409,"Renovação arbitrária rejeitada");
 check((await call(pay,issue)).status===200,"Cobrança criada");
 check((await call(pay,issue)).status===409,"Cobrança duplicada bloqueada");
 check((await call(club,{action:"renew",studentId:"s1",due,next,amount:150,method:"Pix"})).status===409,"Renovação legada bloqueada enquanto cobrança está aberta");
 let own=(await call(pay,undefined,"student")).body.invoices,inv=own[0];
 check(own.length===1&&inv.studentId==="s1"&&!Object.hasOwn(inv,"bankReference"),"Aluno vê somente cobrança própria");
 check((await call(pay,undefined,"s2user")).body.invoices.length===0,"Outro aluno não vê cobrança");
 check((await call(pay,undefined,"other")).body.invoices.length===0,"Outra academia não vê cobrança");
 check(inv.pixPayload.includes("5406150.00")&&inv.pixPayload.endsWith(paylib.pixCRC16(inv.pixPayload.slice(0,-4))),"Pix informa valor e CRC válido");
 check((await call(pay,{...cfg,version:1,pixKey:"another@example.invalid"})).status===409,"Troca do recebedor bloqueada com cobrança aberta");
 let settle={action:"settle",id:inv.id,version:inv.version,paidOn:day,amountCents:15000,bankReference:ref,confirmed:true};
 check((await call(pay,settle,"student")).status===403,"Aluno não dá baixa");
 check((await call(pay,settle,"other")).status===409,"Outro proprietário não dá baixa");
 check((await call(pay,{...settle,amountCents:14900})).status===400,"Valor divergente rejeitado");
 check((await call(pay,{...settle,paidOn:gym.shift(day,1)})).status===400,"Data futura rejeitada");
 check((await call(pay,settle)).status===200,"Concilia pagamento e renova plano");
 check((await call(pay,settle)).status===409,"Baixa repetida bloqueada");
 check((await query("SELECT count(*)::int n FROM club_records WHERE owner='admin' AND payload::jsonb->>'kind'='payment'")).rows[0].n===1,"Um único recebimento canônico");
 check(JSON.parse((await query("SELECT payload FROM gym_entries WHERE owner='admin' AND id='s1'")).rows[0].payload).membership.due===next,"Vencimento prorrogado corretamente");
 check((await call(finance,undefined)).body.payments.some(p=>p.studentId==="s1"&&p.amount===150),"Financeiro existente reflete o Pix");
 check((await call(pay,{...issue,studentId:"s2"})).status===200,"Segunda cobrança independente");
 inv=(await call(pay,undefined,"s2user")).body.invoices[0];
 check((await call(pay,{...settle,id:inv.id,version:inv.version})).status===409,"Mesmo End-to-End não paga outra cobrança");
 await query("UPDATE gym_entries SET payload=jsonb_set(payload::jsonb,'{membership,fee}','160')::text WHERE id='s2' AND owner='admin'");
 check((await call(pay,undefined,"s2user")).body.invoices[0].pixPayload==="","Plano alterado oculta Pix desatualizado");
 check((await call(pay,{...settle,id:inv.id,version:inv.version,bankReference:"E87654321"+"12345678901234567890123"})).status===409,"Plano alterado impede renovação por cobrança antiga");
 check((await call(pay,{action:"cancel",id:inv.id,version:inv.version,reason:"Valor alterado pelo administrador"})).status===200,"Cancelamento preserva histórico");
 check((await call(access,{action:"token"},"teacher")).status===403,"Equipe não gera credencial de aluno");
 check((await call(access,{action:"token"},"student",{origin:"https://other.invalid"})).status===403,"Origem forjada rejeitada");
 const token=async(role="student")=>{const r=await call(access,{action:"token"},role);assert.equal(r.status,200,JSON.stringify(r.body));return r.body.code};
 const scan=async(code,direction="entry",role="admin")=>call(access,{action:"scan",code,direction},role);
 let code=await token();
 check((await scan(code,"entry","other")).body.allowed===false,"QR não autoriza outra academia e não é consumido lá");
 const entered=await scan(code);check(entered.body.allowed&&entered.body.reason==="ok","QR válido libera registro da entrada");
 check((await scan(code)).body.reason==="invalid","Repetição do QR negada");
 check((await scan(await token())).body.reason==="alreadyInside","Nova entrada duplicada negada");
 check((await call(access,undefined,"student")).body.inside===true,"Aluno consulta apenas sua visita aberta");
 check((await call(access,undefined,"s2user")).body.inside===false,"Outro aluno não vê ocupação individual alheia");
 check((await scan(await token(),"exit")).body.allowed,"Saída fecha a visita");
 check((await query("SELECT count(*)::int n FROM gym_entries WHERE owner='admin' AND payload::jsonb->>'kind'='checkin' AND payload::jsonb->>'studentId'='s1'")).rows[0].n===1,"Entrada gera presença canônica única");
 code=await token();await query("UPDATE access_tokens SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[auth.hashToken(code)]);
 check((await scan(code)).body.reason==="invalid","QR expirado recusado");
 const old=await token(),fresh=await token();check((await scan(old)).body.reason==="invalid","Novo QR invalida o anterior");
 check((await scan(fresh)).body.allowed,"QR renovado aceita entrada");
 check((await scan(await token(),"exit")).body.allowed,"Saída registrada");
 check((await query("SELECT count(*)::int n FROM gym_entries WHERE owner='admin' AND payload::jsonb->>'kind'='checkin'")).rows[0].n===1,"Múltiplas visitas não duplicam presença diária");
 check((await call(access,{action:"settings",version:0,blockOverdue:true,graceDays:0},"staff")).status===403,"Admin adicional não configura política");
 check((await call(access,{action:"settings",version:0,blockOverdue:true,graceDays:0})).status===200,"Política de inadimplência ativada");
 check((await scan(await token("s2user"))).body.reason==="overdue","Entrada vencida bloqueada pela política");
 check((await call(access,{action:"manual",studentId:"s2",direction:"entry",reason:"Celular sem bateria",confirmed:true})).body.allowed===false,"Registro manual não ignora política");
 check((await call(access,{action:"settings",version:1,blockOverdue:false,graceDays:0})).status===200,"Política de aviso reativada");
 check((await scan(await token("s2user"))).body.reason==="financialWarning","Vencido entra com alerta quando bloqueio desativado");
 await query("UPDATE gym_entries SET payload=jsonb_set(payload::jsonb,'{membership,status}','\"Pausado\"')::text WHERE id='s2'");
 check((await scan(await token("s2user"),"exit")).body.allowed,"Saída livre mesmo plano pausado");
 check((await scan(await token("s2user"))).body.reason==="paused","Plano pausado recusa entrada");
 code=await token();await query("DELETE FROM auth_sessions WHERE token_hash=$1",[auth.hashToken(sessions.student)]);
 check((await scan(code)).body.reason==="invalid","QR de sessão revogada recusado");
 sessions.student=await auth.createSession({id:"student"});
 const dev=await call(access,{action:"deviceCreate",label:"Recepção teste",direction:"entry",currentPassword:password});
 check(dev.status===200&&dev.body.token?.startsWith("TD1-"),"Leitor com segredo individual criado");
 check(!(await call(access,undefined)).body.devices.some(d=>Object.hasOwn(d,"token_hash")||Object.hasOwn(d,"token")),"Segredo não reaparece na consulta");
 code=await token();
 check((await call(device,{code},null)).status===401,"Dispositivo não autenticado negado");
 const gate=await call(device,{code},null,{bearer:dev.body.token});
 check(gate.status===200&&gate.body.allowed&&!Object.hasOwn(gate.body,"studentName"),"API de leitor registra entrada sem expor aluno");
 check((await call(device,{code},null,{bearer:dev.body.token})).status===429,"Leitor tem intervalo mínimo entre consultas");
 check((await call(access,{action:"deviceRevoke",id:dev.body.id})).status===200,"Revogação do leitor");
 check((await call(device,{code:await token()},null,{bearer:dev.body.token})).status===401,"Leitor revogado não valida QR");
 check((await call(access,{action:"manual",studentId:"s1",direction:"exit",confirmed:true,reason:"Saída conferida pela recepção"})).body.allowed,"Saída manual auditável");
 check((await query("SELECT count(*)::int n FROM access_visits WHERE exited_at IS NULL")).rows[0].n===0,"Nenhuma visita aberta após todas as saídas");
 console.log(n+" verificações Tribo Pay e Tribo Access aprovadas.");
}finally{await db.close()}
