import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const req=createRequire(import.meta.url);
function load(name,deps={}){
 const exports={};const code=readFileSync(new URL("../lib/"+name+".ts",import.meta.url),"utf8");
 new Function("exports","require",ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(exports,id=>deps[id]??req(id));
 return exports;
}
const g=load("gym"),o=load("series-outbox",{"./gym":g}),a=load("appointments",{"./gym":g}),n=load("portal-notices",{"./gym":g,"./appointments":a,"./evolution":load("evolution",{"./gym":g})});
let count=0;function check(v,m){assert.ok(v,m);console.log("PASS "+m);count++}
const day="2026-12-28",data=g.demoData(day),plan={...data.find(e=>e.kind==="plan"),days:[g.weekdays(day)]};
const e=plan.exercises[0],machines=data.filter(e=>e.kind==="machine"),scope="a".repeat(64);
const storage=new class{m=new Map;get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}getItem(k){return this.m.get(k)??null}setItem(k,v){this.m.set(k,v)}removeItem(k){this.m.delete(k)}};
const command=(version,index,kg)=>({action:"series",offlineScope:scope,requestId:crypto.randomUUID(),planId:plan.id,exerciseId:e.id,date:day,version,planVersion:1,change:{op:"set",index,entry:{kg,reps:"10"}},created:version,label:e.name});
const c1=command(0,0,25),c2=command(1,1,27.5);
o.enqueue(storage,c1);o.enqueue(storage,c2);
check(o.listPending(storage,scope).length===2,"duas séries persistidas e ordenadas");
check(!o.listPending(storage,"b".repeat(64)).length,"fila não se mistura com outra conta");
const rows=[{data:plan,version:1}],overlay=o.overlaySeries(rows,machines,o.listPending(storage,scope)),s=overlay.find(r=>r.data.kind==="session");
check(s.version===2&&s.data.items[0].rounds.length===2&&s.data.items[0].kg===27.5,"dois registros offline visíveis na ficha");
check(rows.length===1&&!rows[0].data.exercises[0].rounds,"prescrição original não alterada");
check(!o.overlaySeries([{data:plan,version:2}],machines,[c1]).some(r=>r.data.kind==="session"),"ficha modificada não recebe projeção antiga");
check(o.overlaySeries(overlay,machines,[c1,c2]).find(r=>r.data.kind==="session").version===2,"não duplica série já confirmada");
o.removePending(storage,c1);check(o.listPending(storage,scope).length===1,"remove somente série confirmada");
const sub={kind:"subscription",id:"s",studentId:plan.studentId,offerId:"o",due:g.shift(day,3),price:100,status:"Ativo"};
const appt={id:"a",day:g.shift(day,1),start:540,end:600,kind:"assessment",status:"scheduled",version:1};
const latest={...data.find(x=>x.kind==="assessment"),id:"assessment-now",kind:"assessment",date:day,nextDate:g.shift(day,8)};
const notices=n.buildNotices([plan,latest],sub,[appt],day,480);
check(notices.some(x=>x.type==="training")&&notices.some(x=>x.type==="renewal")&&notices.some(x=>x.type==="appointment"),"avisos de treino, renovação e agenda");
check(!notices.some(x=>x.type==="assessment"),"evita lembrete de avaliação já agendada");
const read=new Set(notices.map(x=>x.id));check(n.buildNotices([plan,latest],sub,[appt],day,480,read).every(n=>n.read),"leitura preservada por identificadores");
check(n.buildNotices([plan,latest],sub,[],day,480).some(x=>x.type==="assessment"),"reavaliação próxima sem agendamento");
check(!n.buildNotices([plan,latest],{...sub,status:"Pausado"},[],day,480).some(x=>x.type==="renewal"),"plano pausado não gera renovação");
check(!n.buildNotices([plan],undefined,[{...appt,day,start:420,end:450}],day,480).some(x=>x.type==="appointment"),"horário passado não recebe lembrete");
console.log(count+" verificações do portal instalável aprovadas");
