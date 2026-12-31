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
const api=load("app/api/journey/route.ts"),j=load("lib/journey.ts");
const get=(id,role="teacher")=>call(api,undefined,role,{query:id?"?student="+id:""});
const post=(body,role="teacher")=>call(api,body,role);
const note={kind:"note",student:"s1",body:"Ajuste de banco",id:crypto.randomUUID()};
check((await get("s1","student")).status===403,"aluno sem acesso a observações");
check((await post(note,"student")).status===403,"escrita reservada à equipe");
check((await post({...note,student:"s3"})).status===409,"escrita isolada por academia");
check((await call(api,note,"admin",{origin:"https://elsewhere.invalid"})).status===403,"origem externa bloqueada");
check((await post({kind:"visit",student:"s2"},"student")).status===400,"acesso do titular");
for(let i=0;i<2;i++){
 check((await post({kind:"visit"},"student")).status===200,"acesso do aluno");
 check((await post({kind:"guided",student:"s1"})).status===200,"confirmação de acompanhamento");
 check((await post(note)).status===200,"observação salva");
}
await query("INSERT INTO club_records(owner,id,payload) VALUES('admin','example',$1)",[JSON.stringify({kind:"subscription",studentId:"s1",status:"Ativo",due})]);
const result=await get("s1"),m=result.body.students[0];
check(!!m.visit&&!!m.guided&&m.account,"portal e orientação");
check(result.body.notes.length===1&&result.body.notes[0].body===note.body,"anotação sem duplicação");
check(m.subscription===null&&(await get("s1","admin")).body.students[0].subscription.status==="Ativo","financeiro reservado");
check((await get("s1","other")).status===404,"outra academia sem acesso");
check((await get("s2")).body.notes.length===0&&!((await get("s2")).body.students[0].visit),"sem mistura de fichas");
const st=person("s1","Aluno A"),teachers=[{enabled:true,activated:true,studentIds:["s1"]}];
const records=[st,{kind:"checkin",date:day,studentId:"s1"},{kind:"assessment",date:day,studentId:"s1"},{kind:"plan",studentId:"s1"}];
const status=(x,admin)=>j.journey(st,j.byStudent(records,day),teachers,x,admin,day);
check(!status(m,true).remaining.length&&status(m,true).steps.length===7,"sete etapas");
check(status({...m,direction:"exit"},false).steps.length===6&&!status({...m,direction:"exit"},false).inGym,"saída sobrepõe presença");
check(status({...m,guided:null},true).remaining.length===1,"check-in não confirma orientação");
await db.close();
