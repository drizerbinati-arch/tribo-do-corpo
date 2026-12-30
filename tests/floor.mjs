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

const api=load("app/api/floor/route.ts"),{makePiece,initialRoom,analyze,overlaps,inRoom,place,clampToRoom,resizeFromCorner}=load("lib/floor-plan.ts");
const station=(id)=>({kind:"machine",id,name:"Esteira "+id,status:"Disponível",area:"Cardio",notes:"private-note"});
const first=station("a"),second=station("b");
const piece={...makePiece("x","machine",first),w:1,h:2,x:2,y:2};
const aisle={...makePiece("aisle","aisle"),x:5,y:5,w:8,h:1};
const zone={...makePiece("zone","zone"),x:3,y:2,w:6,h:4};
const r={...initialRoom("one"),items:[piece,aisle,zone]},plan={shared:false,rooms:[r]};
const post=(version,items=r.items,shared=false)=>({version,plan:{shared,rooms:[{...r,items}]}});
try{
 const ar=analyze(r);
 check(ar.used===2&&ar.free===86&&ar.reserved===8&&!ar.issues.size,"áreas sem duplicar a zona");
 check(overlaps(piece,{...piece,x:3.4,angle:90})&&!overlaps(piece,{...piece,x:3.5,angle:90}),"toque e colisão a 90°");
 check(overlaps(piece,{...piece,x:3.4,angle:45})&&!overlaps(piece,{...piece,x:4,angle:45}),"colisão diagonal");
 for(let angle=0;angle<360;angle++){const q=clampToRoom({...piece,x:-1,y:9,angle},r);assert.ok(inRoom(q,r))}
 check(!inRoom({...piece,x:0},r),"contenção em todos os ângulos");
 const resized=resizeFromCorner({...piece,angle:90},{x:1,y:1},{x:-.5,y:1},true,r);
 check(resized.w===2&&resized.h===2.5&&resized.x===1.75&&resized.y===2.5,"redimensionar mantendo o canto oposto");
 check(inRoom(resizeFromCorner(piece,{x:1,y:1},{x:50,y:25},false,r),r),"redimensionamento limitado pela sala");
 const fit=place(r,{...piece,id:"y"},{x:2,y:2});
 check(fit&&!analyze({...r,items:[...r.items,fit]}).issues.size,"posicionamento automático");
 for(const [owner,m] of [["admin",first],["admin",second],["other",station("foreign")]]){
  await query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[owner,m.id,JSON.stringify(m)]);
 }
 check((await call(api,undefined,"anon")).status===401,"sessão obrigatória");
 check((await call(api)).body.stations.length===2,"catálogo da academia");
 check((await call(api,post(0),"teacher")).status===403&&(await call(api,post(0),"student")).status===403,"edição restrita");
 check((await call(api,post(0),"admin",{origin:"https://other.invalid"})).status===403,"bloqueio entre origens");
 for(const [what,items] of [["limite",[{...piece,x:0}]],["dimensão",[ {...piece,w:-1}]],["colisão",[piece,{...aisle,y:2}]],["duplicidade",[piece,{...piece,id:"b",x:7}]],["outra academia",[{...piece,machine:"foreign"}]]]){
  check((await call(api,post(0,items))).status===422,what)
 }
 const saved=await call(api,post(0));
 check(saved.body.version===1,"criação transacional "+JSON.stringify(saved.body));
 check((await call(api,undefined,"other")).body.plan===null,"isolamento entre academias");
 check((await call(api,undefined,"teacher")).body.plan.rooms[0].items.length===3,"professor vê a planta");
 check((await call(api,undefined,"student")).body.plan===null,"portal fechado por padrão");
 check((await call(api,post(0))).status===409,"criação concorrente");
 check((await call(api,post(1,r.items,true))).body.version===2,"publicar");
 check((await call(api,post(1))).status===409,"versão obsoleta não sobrescreve");
 await query("INSERT INTO equipment_use(owner,id,machine_id,student_id,started,day,payload) VALUES('admin','use1','a','s2',123,$1,'{}')",[day]);
 const student=(await call(api,undefined,"student")).body;
 check(student.stations.length===1&&student.occupied[0]==="a"&&!JSON.stringify(student).includes("private-note")&&!JSON.stringify(student).includes('"s2"'),"portal sem dados de outros alunos e sem notas privadas");
 check((await call(api,post(2,[]))).body.version===3,"remover da planta");
 check((await query("SELECT id FROM gym_entries WHERE owner='admin' AND id='a'")).rowCount===1&&(await query("SELECT id FROM equipment_use WHERE id='use1'")).rowCount===1,"preserva cadastro e uso");
 console.log(n+" testes concluídos");
}finally{await db.close()}
