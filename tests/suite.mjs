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
 const r=await route[body===undefined?"GET":"POST"](new Request(origin+"/api/test"+(extra.query||""),{method:body===undefined?"GET":"POST",headers:{origin:extra.origin||origin,cookie:sessions[role]?"tribo_session="+sessions[role]:"","Content-Type":"application/json",...(extra.bearer?{authorization:"Bearer "+extra.bearer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {status:r.status,body:await r.json()};
}

const suite=load("app/api/suite/route.ts"),{randomUUID}=require("node:crypto");
const id=()=>randomUUID(),get=(module,role="admin",params="")=>call(suite,undefined,role,{query:"?module="+module+params}),send=(body,role="admin")=>call(suite,body,role);
async function good(body,role="admin"){const r=await send(body,role);assert.equal(r.status,200,JSON.stringify(r.body));return r.body}
try{
 for(const module of ["connect","sign","insights","store","classes","coach","safe","multi"]){const r=await get(module);check(r.status===200,"Consulta "+module+" "+JSON.stringify(r.body.error||""))}
 check((await get("connect","student")).status===403,"Aluno não acessa CRM");
 check((await get("safe","staff")).status===403,"Auditoria restrita ao proprietário");
 const unit=id();await good({action:"unitCreate",id:unit,name:"Tribo Centro",address:"Rua de teste"});
 check((await send({action:"unitCreate",id:id(),name:"Outra unidade",address:""},"staff")).status===403,"Somente proprietário configura unidades");
 await good({action:"assignUnit",studentId:"s1",unitId:unit});
 check((await get("multi")).body.students.find(s=>s.id==="s1").unit==="Tribo Centro","Vínculo real de aluno");
 check((await get("multi","other")).body.units.length===0,"Separação por academia");
 const lead=id(),offer={kind:"offer",id:"offer-a",name:"Mensal",price:150,vip:false,active:true,benefits:"",period:"Mensal"};
 await query("INSERT INTO club_records(owner,id,payload) VALUES($1,$2,$3)",["admin",offer.id,JSON.stringify(offer)]);
 const body={action:"leadCreate",id:lead,name:"Novo Aluno",email:"novo@example.invalid",phone:"5511999999999",contactAllowed:true,source:"Indicação",stage:"new",nextContact:day,trialDay:null,notes:"",unitId:unit};
 await good(body);
 check((await get("connect")).body.leads[0].contact_allowed,"Autorização de contato armazenada");
 check((await send({action:"leadMove",id:lead,version:1,stage:"proposal"},"other")).status===409,"Outra academia não altera lead");
 await good({action:"leadMove",id:lead,version:1,stage:"proposal"});
 check((await send({action:"leadMove",id:lead,version:1,stage:"contact"})).status===409,"Versão conflitante rejeitada");
 const enrolled=await good({action:"enroll",id:lead,version:2,offerId:offer.id,due:day,confirmed:true}),sid=enrolled.entity;
 check(!!sid&&(await get("connect")).body.enrollments[0].student_id===sid,"Conversão gera matrícula pendente");
 await query("INSERT INTO auth_users(id,email,password_hash,role) VALUES($1,$2,$3,'student')",["newstudent","novo@example.invalid",auth.hashPassword(password)]);
 sessions.newstudent=await auth.createSession({id:"newstudent"});
 const manual=()=>call(access,{action:"manual",studentId:sid,direction:"entry",reason:"Teste de matrícula",confirmed:true});
 check((await manual()).body.allowed===false,"Entrada bloqueada antes de aceite e pagamento");
 const doc=id();await good({action:"contractCreate",id:doc,studentId:sid,title:"Contrato teste",body:"Condições fictícias de teste para validar somente o fluxo de aceite eletrônico.",enrollment:true});
 const docData=(await get("sign","newstudent")).body.docs[0];check(docData.id===doc&&docData.document_hash.length===64,"Documento disponível somente para titular");
 check((await get("sign","student")).body.docs.length===0,"Outro aluno não recebe o documento");
 const acceptance={action:"contractSign",id:doc,hash:docData.document_hash,name:"Novo Aluno",confirmed:true,password};
 check((await send(acceptance,"admin")).status===403,"Admin não aceita pelo aluno");
 check((await send({...acceptance,hash:"0".repeat(64)},"newstudent")).status===409,"Hash incorreto rejeitado");
 await good(acceptance,"newstudent");
 check((await get("sign","newstudent")).body.docs[0].status==="signed","Aceite confirmado com senha");
 check((await manual()).body.allowed===false,"Aceite sozinho não libera");
 check((await send({action:"contractVoid",id:doc,reason:"Tentativa de alterar documento aceito"})).status===409,"Aceite não pode ser cancelado pela edição");
 const cfg={action:"settings",pixKey:"123e4567-e12b-12d1-a456-426655440000",merchant:"TRIBO DO CORPO",city:"MOCOCA",version:0,currentPassword:password};
 assert.equal((await call(pay,cfg)).status,200);
 let r=await call(pay,{action:"issue",studentId:sid,due:day,nextDue:paylib.nextBilling(day),amountCents:15000});assert.equal(r.status,200,JSON.stringify(r.body));
 const inv=(await call(pay,undefined)).body.invoices.find(x=>x.studentId===sid);
 r=await call(pay,{action:"settle",id:inv.id,version:inv.version,paidOn:day,amountCents:15000,bankReference:"E1234567812345678901234567890123",confirmed:true});assert.equal(r.status,200,JSON.stringify(r.body));
 check((await get("connect")).body.enrollments[0].activated_at,"Aceite e pagamento ativam matrícula");
 check((await manual()).body.allowed===true,"Tribo Access libera após as duas condições");
 await good({action:"followup",id:id(),studentId:"s1",note:"Contato de acompanhamento",day});
 check((await get("connect")).body.followups.length===1,"Histórico de acompanhamento");
 const product=id();await good({action:"productCreate",id:product,sku:"TEST",name:"Garrafa teste",priceCents:3000,minStock:2});
 await good({action:"stock",id:id(),productId:product,quantity:4,reason:"Entrada inicial"});
 const sale={action:"sale",id:id(),productId:product,studentId:"s1",unitId:unit,quantity:2,priceCents:3000,method:"Pix",confirmed:true};
 await good(sale);check((await good(sale)).replayed,"Venda reexecutada sem duplicação");
 check((await send({...sale,id:id(),quantity:3})).status===409,"Estoque negativo bloqueado");
 check((await get("store")).body.products[0].stock===2,"Estoque baixado");
 check((await query("SELECT amount_cents FROM finance_entries WHERE owner='admin' AND id=$1",[sale.id+":1"])).rows[0].amount_cents===6000,"Receita de venda registrada uma vez");
 check((await get("store","student")).body.products[0].stock===undefined,"Portal não expõe saldo do estoque");
 await good({action:"saleReturn",id:id(),saleId:sale.id,reason:"Devolução integral de teste",restock:true,method:"Pix",confirmed:true});
 check((await get("store")).body.products[0].stock===4,"Devolução repõe estoque");
 check((await get("store")).body.sales[0].returned,"Devolução aparece no histórico");
 check((await query("SELECT amount_cents FROM finance_entries WHERE owner='admin' AND direction='expense'")).rows[0].amount_cents===6000,"Devolução registra despesa");
 for(const s of ["s1","s2"])await query("UPDATE gym_entries SET payload=jsonb_set(payload::jsonb,'{membership,due}',to_jsonb($2::text))::text WHERE owner='admin' AND id=$1",[s,gym.shift(day,30)]);
 const classId=id(),tomorrow=gym.shift(day,1);
 const cl={action:"classCreate",id:classId,name:"Aula coletiva",day:tomorrow,start:600,end:660,capacity:1,unitId:unit,teacherId:"teacher"};
 await good(cl);check((await send({...cl,id:id()})).status===409,"Professor não pode ter sobreposição");
 await good({action:"book",id:classId},"student");await good({action:"book",id:classId},"s2user");
 check((await get("classes","student")).body.classes[0].my_status==="booked","Primeira reserva confirmada");
 check((await get("classes","s2user")).body.classes[0].my_status==="waiting","Lotação gera lista de espera");
 await good({action:"unbook",id:classId},"student");
 check((await get("classes","s2user")).body.classes[0].my_status==="booked","Vaga liberada promove espera");
 check((await get("classes","teacher")).body.classes.length===1,"Professor consulta aula atribuída");
 check((await send({action:"classAttendance",id:classId,studentId:"s2",status:"attended"},"teacher")).status===409,"Presença antes da aula bloqueada");
 await good({action:"classCancel",id:classId});check((await get("classes","s2user")).body.classes[0].my_status==="cancelled","Cancelamento notifica status da reserva");
 const coach=await good({action:"coachSuggest",focus:"Geral",count:4,useAI:false},"teacher");check(coach.keys.length===4&&coach.source==="catalog","Sugestão local funciona sem API");
 check((await send({action:"coachSuggest",focus:"Geral",count:4,useAI:true},"teacher")).status===409,"IA externa desativada");
 const plan={action:"coachPublish",id:id(),studentId:"s1",name:"Ficha teste",focus:"Geral",days:[1,3],minutes:30,items:coach.keys.map(key=>({key,sets:2,reps:"10",kg:0,rest:60})),reviewed:true};
 check((await send({...plan,reviewed:false},"teacher")).status===400,"Revisão técnica obrigatória");
 await good(plan,"teacher");check((await query("SELECT id FROM gym_entries WHERE owner='admin' AND id=$1",[plan.id])).rowCount===1,"Ficha publicada no módulo existente");
 const metrics=await get("insights");check(metrics.status===200&&metrics.body.metrics.lead.won===1,"Insights reflete matrícula");
 check((await get("insights","admin","&unit="+unit)).body.metrics.total>=1,"Filtro por unidade");
 check((await get("safe")).body.audit.length>=15,"Operações registradas na auditoria");
 console.log("Suite: "+n+" verificações concluídas.");
}finally{await db.close()}
