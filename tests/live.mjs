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
const live=load("app/api/live/route.ts");
const request=async(role,body,status=200)=>{
 const r=await call(live,body,role);assert.equal(r.status,status,JSON.stringify([body,r]));return r.body
};
try{
 const m={kind:"machine",id:"m1",status:"Disponível",name:"Esteira 01",area:"Cardio"};
 await query("INSERT INTO gym_entries VALUES('admin','m1',$1,1)",[JSON.stringify(m)]);
 const settings={seat:"2",backrest:"3",height:"5"};
 await request("guest",undefined,401);
 await request("otherstudent",{action:"fit",machine:"m1",settings},404);
 await request("student",{action:"fit",machine:"m1",settings});
 check((await request("student")).fits[0].seat==="2" && !(await request("teacher")).fits.length && !(await request("s2user")).fits.length,"regulagens individuais");
 await request("student",{action:"fit",machine:"m1",settings:{seat:"",backrest:"",height:""}});
 check(!(await request("student")).fits.length,"limpar regulagens");
 await request("student",{action:"help",machine:"m1"},409);
 await query("INSERT INTO equipment_use VALUES('admin','use1','m1','s1',1,NULL,$1,'{}')",[day]);
 await request("s2user",{action:"help",machine:"m1"},403);
 await request("teacher",{action:"help",machine:"m1"},403);
 await request("student",{action:"watch",machine:"m1"},403);
 await request("student",{action:"help",machine:"m1"});
 await request("student",{action:"help",machine:"m1"},409);
 let id=(await request("teacher")).requests[0].id;
 check((await request("admin")).requests[0].student==="Aluno A"&&!(await request("other")).requests.length&&!(await request("s2user")).requests.length,"chamado só para a academia");
 await request("s2user",{action:"dismiss",id},403);
 await request("student",{action:"take",id},403);
 await request("teacher",{action:"take",id});
 await request("admin",{action:"take",id},409);
 check((await request("student")).requests[0].state==="taken","equipe assumiu o chamado uma única vez");
 await request("teacher",{action:"done",id});
 check(!(await request("teacher")).requests.length,"chamado atendido");
 await request("student",{action:"dismiss",id});
 await query("INSERT INTO club_records VALUES('admin','sub:s2',$1)",[JSON.stringify({studentId:"s2",kind:"subscription",status:"Pausado"})]);
 await request("s2user",{action:"watch",machine:"m1"},403);
 await query("DELETE FROM club_records WHERE id='sub:s2'");
 await request("s2user",{action:"watch",machine:"m1"});
 check(!(await request("student")).requests.length,"aviso privado");
 await request("s2user",{action:"share",machine:"m1"});
 let share=(await request("student")).requests[0];id=share.id;
 check(share.incoming&&!share.student&&!JSON.stringify(share).includes("Aluno B"),"revezamento anônimo");
 await request("s2user",{action:"accept",id},403);
 await request("student",{action:"decline",id});
 check((await request("s2user")).requests[0].state==="declined","recusa");
 await request("s2user",{action:"dismiss",id});
 await request("s2user",{action:"share",machine:"m1"});
 id=(await request("student")).requests[0].id;
 await request("student",{action:"accept",id});
 check((await request("s2user")).requests[0].state==="accepted"&&(await query("select * from equipment_use where ended is null")).rows.length===1,"aceite não duplica o uso");
 await query("update equipment_use set ended=2");
 check((await request("s2user")).requests[0].state==="free","aviso de liberação");
 await query("INSERT INTO equipment_use VALUES('admin','use2','m1','s1',3,NULL,$1,'{}')",[day]);
 check((await request("s2user")).requests[0].state==="ended","aparelho já ocupado de novo");
 await query("UPDATE live_request SET expires=now()-interval '1 minute'");
 check(!(await request("s2user")).requests.length,"expiração");
 check((await call(live,{action:"help",machine:"m1"},"student",{origin:"https://other.invalid"})).status===403,"origem de outro site recusada");
}finally{await db.close()}

const {routeTo,closeFits}=load("lib/live-map.ts"),{makePiece,hit,initialRoom}=load("lib/floor-plan.ts");
const room=initialRoom("s1","Sala",10,8);
const part=(kind,id,x,y,w,h,angle=0)=>({...makePiece(id,kind),x,y,w,h,angle,...(kind==="machine"?{machine:id}:{})});
const press=part("machine","press",8,4,1,2,25),door=part("door","d",.3,5,.6,1.1),wall=part("wall","w",5,4,.24,6,12);
room.items=[press,door,wall];
const path=routeTo(room,"press");
check(path.length>2&&hit(door,path[0])&&hit(press,path.at(-1),.55),"rota da entrada até o aparelho");
for(let i=1;i<path.length;i++){
 const a=path[i-1],b=path[i];
 for(let f=0;f<=100;f++)assert.ok(!hit(wall,{x:a.x+(b.x-a.x)*f/100,y:a.y+(b.y-a.y)*f/100}));
}
check(!routeTo({...room,items:[press,door,{...wall,angle:0,h:8}]},"press").length,"não atravessa parede contínua");
check(!routeTo({...room,items:[press]},"press").length,"sem entrada, sem rota inventada");
check(!closeFits(room,.2).size&&closeFits({...room,items:[{...press,x:1}]},.4).has("press"),"margem de planejamento considera rotação e limites");
