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
 const js=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const ex={};map.set(path,ex);new Function("exports","require",js)(ex,n=>n.startsWith("@/")?load(n.slice(2)):n.startsWith(".")?load(resolve(dirname(path),n)):require(n));return ex
}
const auth=load("lib/portable-auth.ts"),gym=load("lib/gym.ts");
const origin="https://academy.invalid",password="Example-only-test",day=gym.today(),due=gym.shift(day,5);
process.env.APP_URL=origin;
const sessions={};
for(const [id,role] of [["admin","admin"],["other","admin"],["staff","admin"],["teacher","teacher"],["student","student"],["s2user","student"],["otherstudent","student"]]){
 await query("INSERT INTO auth_users(id,email,password_hash,role) VALUES($1,$2,$3,$4)",[id,id+"@example.invalid",auth.hashPassword(password),role]);
 if(id==="staff"||id==="teacher")await query("INSERT INTO staff_accounts(user_id,owner,enabled,activated_at) VALUES($1,'admin',true,now())",[id]);
 sessions[id]=await auth.createSession({id});
}
const person=(id,name)=>({kind:"student",id,name,unit:"Principal",demo:false,notes:"observação reservada",instructor:"referência reservada",membership:{plan:"Mensal",fee:150,status:"Ativo",due}});
for(const [owner,student,email] of [["admin",person("s1","Aluno A"),"student"],["admin",person("s2","Aluno B"),"s2user"],["other",person("s3","Outro"),"otherstudent"]]){
 await query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[owner,student.id,JSON.stringify(student)]);
 await query("INSERT INTO club_members(email,owner,student_id,enabled) VALUES($1,$2,$3,1)",[email+"@example.invalid",owner,student.id]);
}
let n=0;function check(v,msg){assert.ok(v,msg);console.log("PASS "+msg);n++}
async function call(route,body,role="admin",extra={}){
 const r=await route[body===undefined?"GET":"POST"](new Request(origin+"/api/test"+(extra.query||""),{method:body===undefined?"GET":"POST",headers:{origin:extra.origin||origin,cookie:sessions[role]?"tribo_session="+sessions[role]:"","Content-Type":"application/json",...(extra.bearer?{authorization:"Bearer "+extra.bearer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {status:r.status,body:await r.json()};
}
const registry=load("app/api/registration/route.ts"),rel=load("app/api/relationships/route.ts"),helpers=load("lib/registration.ts"),review=load("lib/plan-review.ts");
const read=(id,role="admin",preview=false)=>call(registry,undefined,role,{query:"?student="+id+(preview?"&portal=1":"")});
const extra={...helpers.blankDetails,code:"TC-023",since:"2024-08-01",emergencyName:"Contato do teste",emergencyPhone:"(16) 98888-0000",zip:"00000000",city:"Mococa",state:"SP"};
const save=(student,version,details=extra,role="admin")=>call(registry,{student,version,details},role);
try{
 const init=await read("s1");
 const club=load("app/api/club/route.ts");
 const profile=await call(club,undefined,"student",{query:"?portal=1&student=s2"});
 check(profile.status===200&&profile.body.student.id==="s1"&&!JSON.stringify(profile.body).includes("reservada"),"portal sem observações internas e com vínculo da sessão");
 check((await read("s1","anonymous")).status===403,"exige sessão válida");
 check((await call(registry,{student:"s1",version:0,details:extra},"admin",{origin:"https://other.invalid"})).status===403,"recusa alteração de outra origem");
 check((await read("s1","staff")).status===200,"administrador da equipe consulta a própria academia");
 check(helpers.birthdayLabel({...init.body.contact,birthYear:2000,birthMonth:3,birthDay:2},"2026-03-01").endsWith("25 anos"),"idade antes do aniversário");
 check(helpers.birthdayLabel({...init.body.contact,birthYear:2000,birthMonth:3,birthDay:2},"2026-03-02").endsWith("26 anos"),"idade atualizada no aniversário");
 check(init.status===200&&init.body.version===0&&init.body.details.code===""&&init.body.accounts[0].registered,"cadastro antigo e vínculo do portal");
 check((await read("s1","other")).status===404&&(await read("s1","teacher")).status===403,"dados reservados por perfil e academia");
 check((await read("s2","student")).status===404&&(await read("s3","student")).status===404,"aluno só consulta a própria ficha");
 check((await save("s1",0,extra,"student")).status===403&&(await save("s1",0,extra,"teacher")).status===403,"controle de escrita");
 check((await save("s3",0)).status===404,"outra academia não pode editar");
 check((await save("s1",0,{...extra,zip:"1"})).status===422&&(await save("s1",0,{...extra,since:"2032-02-30"})).status===422,"CEP e data inválidos");
 const first=await save("s1",0);
 assert.equal(first.status,200,JSON.stringify(first));
 check(first.body.version===1&&first.body.details.zip==="00000-000","matrícula e endereço salvos");
 check((await save("s1",0)).status===409,"não sobrescreve edição paralela");
 check((await save("s2",0,{...extra,code:"tc-023"})).status===409,"matrícula única por academia");
 check((await save("s3",0,extra,"other")).status===200,"outra academia pode usar o mesmo número");
 check((await save("s1",1,{...extra,number:"201"})).body.version===2,"atualiza com versão correta");
 const settings={action:"contact",phone:"+5516999991111",birthdayAllowed:true,renewalAllowed:false,birthDay:29,birthMonth:2,birthYear:2000,version:0};
 check((await call(rel,{...settings,birthYear:2001},"student")).status>=400,"29 de fevereiro inválido");
 const applied=await call(rel,settings,"student");assert.equal(applied.status,200,JSON.stringify(applied));
 const person=await read("s1","student");
 check(person.body.contact.birthYear===2000&&person.body.details.number==="201"&&person.body.contact.birthdayAllowed&&!person.body.contact.renewalAllowed,"nascimento e consentimentos sem duplicação");
 const {birthYear,...legacy}=settings;
 await call(rel,{...legacy,version:1,birthDay:21},"student");
 check((await read("s1")).body.contact.birthYear===2000,"edição de tela anterior preserva ano");
 check((await call(rel,{...settings,studentId:"s2"})).status===403,"administração não concede autorização");
 await query("INSERT INTO suite_leads(owner,id,name,student_id,stage,email,source) VALUES('admin',$1,'Visitante','s1','won','inicial@example.invalid','Site')",[crypto.randomUUID()]);
 await query("INSERT INTO club_records(owner,id,payload) VALUES ('admin','sub:s1',$1),('admin','vip',$2)",[JSON.stringify({id:"sub:s1",kind:"subscription",offerId:"vip",studentId:"s1",price:165,status:"Ativo",due}),JSON.stringify({id:"vip",kind:"offer",name:"Plano Ouro",period:"Mensal",vip:true})]);
 const combined=(await read("s1")).body;
 check(combined.source.channel==="Site"&&combined.subscription.name==="Plano Ouro"&&combined.subscription.price===165,"origem comercial e assinatura vinculadas");
 check(!("source" in (await read("s1","student")).body)&&!("source" in (await read("s1","admin",true)).body),"origem comercial restrita à administração");
 check(!JSON.stringify(combined).includes("password_hash")&&!JSON.stringify(combined).includes("token_hash"),"sem credenciais");
 await query("UPDATE club_members SET enabled=0 WHERE student_id='s1'");
 check((await read("s1","student")).status>=400,"acesso desativado");
 const m={id:"leg",kind:"machine",specs:{load:{min:0,max:90,step:5},adjust:[{part:"Banco",min:1,max:8,unit:"posição",step:1}]}};
 const a={machineId:"leg",kg:75,id:"1",settings:[{part:"Banco",unit:"posição",value:5}]};
 const b={...a,id:"2",kg:100};
 const p={kind:"plan",id:"one",studentId:"s1",name:"A",exercises:[a,b,{id:"3",machineId:"",kg:100}]};
 const demo={kind:"student",id:"s2",name:"Demo",demo:true};
 const list=[m,{id:"s1",kind:"student",name:"Exemplo"},p,demo,{...p,id:"two",studentId:"s2"},{...p,id:"history",kind:"session"}];
 check(review.auditPlans(list).length===1,"somente prescrições reais, ignora sessões e peso livre");
 const impact=review.auditPlans(list,{id:"leg",specs:{adjust:[],load:{min:0,max:80,levels:[0,40,80]}}});
 check(impact.length===2&&impact.filter(x=>x.added).length===1&&impact[0].issues.length===2&&review.counts(impact)==="1 ficha · 1 aluno","impacto sem duplicar alunos ou fichas");
 check(review.auditPlans(list).length===1&&a.kg===75&&a.settings[0].value===5,"prévia não altera a prescrição");
 check(review.conflicts(a,undefined).length===1,"aparelho ausente");
 console.log(n+" testes de cadastro e revisão concluídos");
}finally{await db.close()}
