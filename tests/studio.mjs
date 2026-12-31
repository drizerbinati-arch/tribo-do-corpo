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

const studio=load("app/api/studio/route.ts"),screen=load("app/api/tv/route.ts"),floor=load("app/api/floor/route.ts"),lib=load("lib/studio.ts"),gymApi=load("app/api/gym/route.ts");
const admin=async(action,role="admin")=>{const a=await call(studio,action,role);assert.equal(a.status,200,JSON.stringify(a));return a.body};
try{
 const machine={kind:"machine",id:"maq",status:"Disponível",checks:[],area:"Sala 1",name:"Bike 01"};
 const entry=async(e)=>query("INSERT INTO gym_entries(owner,id,payload,version) VALUES('admin',$1,$2,1)",[e.id,JSON.stringify(e)]);
 await entry(machine);
 const t=Date.parse("2026-12-01T09:50:00-03:00");
 const hp=lib.heatReport(["m","idle"],[{machine_id:"m",started:t-1e6,ended:t+600000},{machine_id:"m",started:t+600000,ended:null},{machine_id:"m",started:t,ended:t+600000,cancelled:true}],t,t+1200000);
 check(hp[0].hour[9]===600000&&hp[0].hour[10]===600000&&hp[1].ms===0&&hp[0].starts===1,"hora local, recorte, uso aberto, cancelamento e ociosidade");
 const ex=(id,mid,alt)=>({id,name:"Teste "+id,machineId:mid,alternativeId:alt,done:false,sets:3,kg:20,rest:60,reps:"10"});
 const p={kind:"plan",id:"plan",studentId:"s1",exercises:[ex("a","maq","b"),ex("b","maq2")]};
 const devices=[machine,{...machine,id:"maq2"}];
 check(lib.smartNext(p,undefined,devices,["maq"]).next.id==="b","alternativa aprovada");
 check(lib.smartNext(p,undefined,devices,["maq","maq2"]).next.id==="a","sem sugestão ocupada");
 check(!lib.smartNext({...p,exercises:[ex("a","maq"),ex("b","maq2")]},undefined,devices,["maq"]).alternate,"sem alternativa não aprovada");
 check((await call(studio,undefined,"anon")).status===401&&(await call(studio,undefined,"teacher")).status===403,"controle de acesso");
 const time=Date.now();await query("INSERT INTO equipment_use(owner,id,machine_id,student_id,started,ended,day,payload) VALUES('admin','a','maq','s1',$1,$2,$3,'{}')",[time-7500000,time-10000,day]);
 await admin({action:"interval",machine:"maq",hours:2});
 let dash=await admin();
 check(dash.stations[0].hours>=2&&dash.heat[0].complete===1&&dash.canPair,"horímetro e resumo administrativo");
 const defect={action:"open",machine:"maq",kind:"defect",due:day,note:"Inspecionar correia"};
 check((await call(studio,defect,"other")).status===404&&(await call(studio,defect,"student")).status===403,"isolamento de ordens");
 check((await call(studio,{...defect,photo:"data:image/jpeg;base64,AA=="})).status===422,"foto inválida");
 const jpg=await require("sharp")({create:{width:5,height:5,channels:3,background:"red"}}).jpeg().toBuffer();
 await admin({...defect,photo:"data:image/jpeg;base64,"+jpg.toString("base64")});
 dash=await admin();const order=dash.work[0].id;
 check(dash.stations[0].status==="Em manutenção"&&dash.work[0].blocked&&dash.work[0].photo,"defeito com foto bloqueia aparelho");
 const photo=await studio.GET(new Request(origin+"/api/studio?photo="+order,{headers:{cookie:"tribo_session="+sessions.admin}}));
 check(photo.status===200&&photo.headers.get("Content-Type")==="image/webp"&&(await photo.arrayBuffer()).byteLength>10,"foto privada convertida");
 check((await call(studio,undefined,"other",{query:"?photo="+order})).status===404,"foto isolada por academia");
 check((await call(studio,defect)).status===409,"impede ordens duplicadas");
 const blocked=await call(club,{action:"start",machineId:"maq"},"student");
 check(blocked.status===409&&blocked.body.error==="Aparelho indisponível.","início bloqueado "+JSON.stringify(blocked));
 const save=await call(gymApi,{data:machine,version:2});
 check(save.status===409&&save.body.error.includes("ordem"),"bloqueio no cadastro do aparelho "+JSON.stringify(save));
 const close={action:"close",machine:"maq",order,cents:20000,supplier:"Oficina",resolution:"Correia trocada",next:next};
 await query("INSERT INTO equipment_use(owner,id,machine_id,student_id,started,day,payload) VALUES('admin','open','maq','s1',$1,$2,'{}')",[time,day]);
 check((await call(studio,close)).status===409,"exige encerramento do uso");
 await query("UPDATE equipment_use SET ended=$1 WHERE id='open'",[Date.now()]);
 await admin(close);dash=await admin();check(dash.work[0].cents===20000&&dash.stations[0].status==="Disponível"&&dash.stations[0].hours<.01,"liberação, custo, reinício do horímetro");
 check((await call(studio,close)).status===409,"impede fechamento repetido");
 await admin({...defect,kind:"preventive",due:next});dash=await admin();
 check(!dash.work[0].blocked&&dash.stations[0].status==="Disponível","agendamento sem bloqueio imediato");
 await query("INSERT INTO live_line(owner,student,machine) VALUES('admin','s1','maq')");
 await admin({action:"block",machine:"maq",order:dash.work[0].id});
 check(!(await query("SELECT * FROM live_line WHERE machine='maq'")).rowCount,"bloqueio de manutenção cancela a fila");
 check((await admin()).stations[0].status==="Em manutenção","início de preventiva bloqueia");
 await entry({kind:"checkin",studentId:"s1",id:"check",date:day});
 await entry({kind:"session",studentId:"s1",id:"workout",planId:"pl",date:day,items:[{...ex("a","maq"),done:true}]});
 check(!(await admin(undefined,"student")).verified,"treino sem confirmação");
 await query("INSERT INTO attendance_confirmations(owner,student_id,day,method,confirmed_by) VALUES('admin','s1',$1,'manual','admin')",[day]);
 const profile=await admin(undefined,"student");
 check(profile.verified&&profile.weekly===1&&profile.series===1&&profile.records[0].kg===20&&!profile.consent,"missões, sequência e recordes");
 check((await call(studio,{action:"pair",version:0},"staff")).status===403,"pareamento só pelo titular");
 await admin({action:"screen",map:false,notice:"Aviso",promo:"Teste",version:0});
 const paired=await admin({action:"pair",version:1});
 const tv=()=>call(screen,undefined,"anon",{bearer:paired.token});
 check((await call(screen,undefined,"anon")).status===401&&(await tv()).body.leaders.length===0,"tela fechada e ranking sem autorização");
 await admin({action:"consent",enabled:true,alias:"Atleta 1"},"student");
 await entry({...machine,id:"maq2",name:"Bike 02"});
 await query("INSERT INTO live_line(owner,student,machine) VALUES('admin','s1','maq2')");
 const shown=(await tv()).body;
 const station=shown.stations.find(x=>x.id==="maq2");
 check(station.waiting===1&&Object.keys(station).sort().join(",")==="area,id,name,status,waiting","TV recebe somente a contagem da fila");
 check(shown.leaders[0].alias==="Atleta 1"&&!JSON.stringify(shown).includes("Aluno A")&&!JSON.stringify(shown).includes("Oficina"),"TV sem dados privados");
 await admin({action:"consent",enabled:false,alias:""},"student");
 check((await tv()).body.leaders.length===0,"revogação de consentimento");
 await admin({action:"revoke",version:2});check((await tv()).status===403,"revogação da tela");
 console.log(n+" testes concluídos");
}finally{await db.close()}
