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
const store=load("app/api/store/route.ts"),lib=load("lib/store.ts"),art=load("lib/apparatus.ts"),suite=load("app/api/suite/route.ts");
const req=(r,role)=>call(store,r,role),ok=async p=>{const r=await p;assert.equal(r.status,200,r.body.error);return r.body};
const id=()=>crypto.randomUUID(),act=(action,body={})=>({action,id:id(),...body}),send=(a,r)=>ok(req(a,r)),read=r=>send(undefined,r);
try{
 check(art.apparatus.length===37&&new Set(art.apparatus.map(x=>art.symbol({name:x.name}))).size===37,"37 ícones distintos");
 for(const x of art.apparatus){
  assert.equal(x.id,art.findIcon({name:x.name}).id);
  assert.equal(readFileSync(join(root,"public/icones-aparelhos",x.id+".svg"),"utf8"),art.symbol({name:x.name,icon:x.id}));
  const m={kind:"machine",name:"Aparelho",id:"id",area:"Pernas",status:"Disponível",checks:[],icon:x.id};
  assert.equal(gym.entrySchema.parse(m).icon,x.id);
 }
 check(art.findIcon({name:"ESTEIRA 12",icon:"leg"}).id==="leg"&&art.findIcon({name:"Cadeira Extensora 3"}).id==="extensora","escolha manual e nome automático");
 check((await req(undefined,"teacher")).status===403,"sem acesso do professor");
 const p=id(),b=id();
 for(const [product,name,price] of [[p,"Água",500],[b,"Camiseta",3000]]){
  await ok(call(suite,{action:"productCreate",id:product,sku:product.slice(0,7),name,priceCents:price,minStock:2}));
  await send(act("details",{product,category:"Itens",cost:200,points:50,promo:0,vendor:null,version:1}));
  await send(act("inventory",{product,version:2,qty:8,code:"A",expires:gym.shift(day,1),reason:"Entrada"}))
 }
 const inventory=()=>read().then(x=>x.products.find(i=>i.id===p));
 check((await inventory()).stock===8,"estoque por lote");
 const bad=act("inventory",{product:p,version:3,qty:-1,reason:"Ajuste"});
 check((await req(bad)).status===409,"não baixa lote sem selecionar");
 check((await req({...bad,code:"A"},"student")).status===403,"aluno não altera saldo");
 await send(act("favorite",{product:p,enabled:true}),"student");
 const mine=await read("student");
 check(mine.favorites.includes(p)&&!mine.products[0].cost&&!mine.stats&&mine.customers.length===1,"catálogo sem custo ou dados de terceiros");
 check(!(await read("s2user")).favorites.length&&!(await read("other")).products.length,"isolamento de academia e favoritos");
 const pay=(amount,method="Dinheiro")=>({method,amount});
 const order=(channel="counter",student="s1")=>act("order",{channel,student,lines:[{qty:1,product:p,redeem:false}],total:500,earned:0,spent:0,confirmed:true});
 const multi={...order(),lines:[...order().lines,{qty:1,product:b,redeem:false}],total:3500,payments:[pay(1000),pay(2500,"Crédito")]};
 check((await req(multi)).status===409&&(await inventory()).stock===8,"falha de caixa desfaz estoque");
 await send(act("open",{opening:10000}));
 await send(multi);
 check((await send(multi)).replayed&&(await inventory()).stock===7,"venda mista idempotente");
 const panel=await read();
 check(panel.orders[0].allocations[0].code==="A"&&!(await read("student")).orders[0].allocations,"lotes visíveis apenas no atendimento");
 check(panel.shift.cash===1000&&panel.shift.net===3500&&panel.stats.profit===3100&&panel.stats.best.length===2,"caixa, custo e ranking");
 check((await req({...order(),total:1,payments:[pay(1)]})).status===409,"preço recalculado");
 check((await req(order("tab"))).status===409,"sem crédito por padrão");
 await send(act("limit",{student:"s1",credit:1000}));
 const a=order("tab"),d=order("tab");await send(a);await send(d);
 check((await req(order("tab"))).status===409,"limite sobre toda a comanda");
 check((await req(act("settle",{orders:[a.id],payments:[pay(500)],confirmed:true}))).status===409,"impede baixa de saldo incompleto");
 await send(act("settle",{orders:[a.id,d.id],payments:[pay(1000)],confirmed:true}));
 check((await read("student")).customers[0].used===0,"fechamento da comanda");
 await query("INSERT INTO pay_settings(owner,pix_key,merchant,city,updated_by) VALUES('admin','loja@example.org','TRIBO','MOCOCA','admin')");
 const web=order("pix");
 check((await req(web,"s2user")).status===403,"pedido não troca aluno");
 await send(web,"student");
 check((await read("student")).orders[0].pix.startsWith('000201')&&!(await read("s2user")).orders.length,"Pix individual e privacidade");
 check((await req(order("pickup"),"student")).status===409,"apenas uma reserva pendente");
 const settle=act("settle",{orders:[web.id],payments:[pay(500,"Pix")],confirmed:true});
 check((await req(settle)).status===409,"Pix exige conciliação");
 const reference="E"+"1".repeat(31);await send({...settle,reference});
 check((await req({...order(),payments:[pay(500,"Pix")],reference})).status===409,"Pix não pode ser reutilizado");
 await query("UPDATE store_lots SET expires=$1 WHERE product=$2",[gym.shift(day,-1),p]);
 check((await req(act("status",{stage:"ready",order:web.id}))).status===409,"lote vencido na reserva impede a retirada");
 await query("UPDATE store_lots SET expires=$1 WHERE product=$2",[gym.shift(day,1),p]);
 for(const stage of ["ready","done"])await send(act("status",{stage,order:web.id}));
 check((await read("student")).orders[0].stage==="done","separação e retirada");
 await send(act("status",{order:web.id,stage:"returned",reason:"Desistência",restock:true,confirmed:true,payments:[pay(500)]}));
 check((await inventory()).stock===5,"devolução repõe lote");
 await send(act("rules",{rules:{...lib.defaults,points:2},version:0}));
 await query("UPDATE rewards_config SET active=true,start_day=$1 WHERE owner='admin'",[day]);
 await send({...order(),earned:10,payments:[pay(500)]});
 check((await read("student")).customers[0].balance===10,"compra pontuada");
 const points={...order("pickup"),total:0,spent:50,lines:[{product:b,redeem:true,qty:1}]};
 check((await req(points,"student")).status===409,"impede resgate sem saldo");
 await query("INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day) VALUES('admin','s1','points','adjustment',100,'Teste',$1)",[day]);
 await send(points,"student");
 check((await read("student")).customers[0].balance===60,"resgate integrado");
 await send(act("close",{shift:panel.shift.id,counted:12000}));
 check(!(await read()).shift,"caixa encerrado");
 console.log(n+" testes da loja e dos ícones");
}finally{await db.close()}
